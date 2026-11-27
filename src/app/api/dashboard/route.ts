// ============================================================================
// GET /api/dashboard
// Returns summary counts, inspection outcome trends, low stock alerts,
// and recent audit activity feed.
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/middleware';
import { query } from '@/lib/db';
import { requireCompanyId } from '@/lib/tenant';
import { errorResponse } from '@/lib/errors';
import type {
  DashboardData,
  InspectionTrendPoint,
  LowStockItem,
  RecentActivityEntry,
} from '@/types/api';

export const GET = withAuth(async (req: NextRequest, ctx) => {
  try {
    const companyId = requireCompanyId(ctx.user);
    const url = req.nextUrl;
    const startDate = url.searchParams.get('startDate') || '';
    const endDate = url.searchParams.get('endDate') || '';
    const itemUID = url.searchParams.get('itemUID') || '';
    const hasDateFilter = /^\d{4}-\d{2}-\d{2}$/.test(startDate) && /^\d{4}-\d{2}-\d{2}$/.test(endDate);

    // Each section belongs to a module; a user only gets the numbers of modules they may use
    // (Vezapp admins hold all of them). Sections they may not see come back empty.
    const hasStore = ctx.user.modules.includes('StoreMaster');
    const hasQC = ctx.user.modules.includes('QCMaster');
    const hasInspections = ctx.user.modules.includes('InspectionReports');

    // 1. Summary Counts
    const [items] = hasStore
      ? await query<{ count: number }>('SELECT COUNT(*) as count FROM Items WHERE CompanyID = ?', [companyId])
      : [];
    const [qc] = hasQC
      ? await query<{ count: number }>('SELECT COUNT(*) as count FROM QCMaster WHERE CompanyID = ?', [companyId])
      : [];
    const [inspections] = hasInspections
      ? await query<{ count: number }>(
          `SELECT COUNT(*) as count FROM InspectionReports
           WHERE CompanyID = ?
             AND MONTH(InspectionDate) = MONTH(NOW()) AND YEAR(InspectionDate) = YEAR(NOW())`,
          [companyId]
        )
      : [];

    // 2. Inspection Outcomes Trend (Grouped by InspectionDate)
    // Defaults to the trailing 12 weeks; a custom startDate/endDate (and
    // optional itemUID) narrows both the trend and its total below.
    const trendConditions: string[] = ['r.CompanyID = ?'];
    const trendParams: unknown[] = [companyId];

    if (hasDateFilter) {
      trendConditions.push('r.InspectionDate >= ? AND r.InspectionDate <= ?');
      trendParams.push(startDate, endDate);
    } else {
      trendConditions.push('r.InspectionDate >= DATE_SUB(CURDATE(), INTERVAL 12 WEEK)');
    }
    if (itemUID) {
      trendConditions.push('r.ItemUID = ?');
      trendParams.push(itemUID);
    }
    const trendWhere = `WHERE ${trendConditions.join(' AND ')}`;

    const trendRows = !hasInspections ? [] : await query<{
      periodKey: string;
      periodLabel: string;
      statusName: string;
      cnt: number;
    }>(
      `SELECT
         DATE_FORMAT(r.InspectionDate, '%Y-%u') AS periodKey,
         DATE_FORMAT(r.InspectionDate, '%b %d') AS periodLabel,
         COALESCE(rs.ResultStatusName, 'Unknown') AS statusName,
         COUNT(*) AS cnt
       FROM InspectionReports r
       LEFT JOIN ResultStatus rs ON r.InspectionStatusID = rs.ResultStatusID
       ${trendWhere}
       GROUP BY periodKey, periodLabel, rs.ResultStatusName
       ORDER BY periodKey ASC`,
      trendParams
    );

    // Aggregate into distinct period points
    const periodMap = new Map<string, InspectionTrendPoint>();

    for (const row of trendRows) {
      if (!periodMap.has(row.periodKey)) {
        periodMap.set(row.periodKey, {
          period: row.periodLabel,
          accept: 0,
          reject: 0,
          deviation: 0,
          total: 0,
        });
      }

      const point = periodMap.get(row.periodKey)!;
      const s = (row.statusName || '').toLowerCase();
      const count = Number(row.cnt) || 0;

      if (s.includes('deviation')) {
        point.deviation += count;
      } else if (s.includes('reject') || s.includes('fail')) {
        point.reject += count;
      } else if (s.includes('accept') || s.includes('pass') || s.includes('ok')) {
        point.accept += count;
      } else {
        point.accept += count; // Default bucket for positive outcome
      }
      point.total += count;
    }

    const inspectionTrend: InspectionTrendPoint[] = Array.from(periodMap.values());
    const inspectionTrendTotal = inspectionTrend.reduce((sum, p) => sum + p.total, 0);

    // 3. Items Below Min Level (Table is UnitOfStock, singular). This is a
    // live stock snapshot, not a historical record, so only the item filter
    // applies here — a date range has no meaning against current stock.
    const lowStockConditions = [
      'i.CompanyID = ?',
      'i.CurrentStock IS NOT NULL',
      'i.MinLevel IS NOT NULL',
      'i.CurrentStock < i.MinLevel',
    ];
    const lowStockParams: unknown[] = [companyId];
    if (itemUID) {
      lowStockConditions.push('i.ItemUID = ?');
      lowStockParams.push(itemUID);
    }

    const lowStockItems = !hasStore ? [] : await query<LowStockItem>(
      `SELECT
         i.ItemUID,
         i.ItemName,
         i.CurrentStock,
         i.MinLevel,
         c.CategoryName,
         u.UOMName
       FROM Items i
       LEFT JOIN Categories c ON i.CategoryID = c.CategoryID
       LEFT JOIN UnitOfStock u ON i.UOMID = u.UOMID
       WHERE ${lowStockConditions.join(' AND ')}
       ORDER BY (i.MinLevel - i.CurrentStock) DESC
       LIMIT 15`,
      lowStockParams
    );

    // 4. Stock Analytics & Health (Store Master)
    const stockHealthRows = !hasStore ? [] : await query<{
      status: 'NotTracked' | 'OutOfStock' | 'LowStock' | 'InStock';
      count: number;
    }>(
      `SELECT
         CASE
           WHEN i.MinLevel IS NULL OR i.CurrentStock IS NULL THEN 'NotTracked'
           WHEN i.CurrentStock <= 0 THEN 'OutOfStock'
           WHEN i.CurrentStock < i.MinLevel THEN 'LowStock'
           ELSE 'InStock'
         END AS status,
         COUNT(*) AS count
       FROM Items i
       WHERE i.CompanyID = ?
       GROUP BY status`,
      [companyId]
    );

    let inStockCount = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    let notTrackedCount = 0;

    for (const row of stockHealthRows) {
      const cnt = Number(row.count) || 0;
      if (row.status === 'InStock') inStockCount = cnt;
      else if (row.status === 'LowStock') lowStockCount = cnt;
      else if (row.status === 'OutOfStock') outOfStockCount = cnt;
      else if (row.status === 'NotTracked') notTrackedCount = cnt;
    }

    const categoryDistribution = !hasStore ? [] : await query<{
      categoryName: string;
      itemCount: number;
      totalStock: number;
    }>(
      `SELECT 
         COALESCE(c.CategoryName, 'Uncategorized') AS categoryName,
         COUNT(i.ItemUID) AS itemCount,
         COALESCE(SUM(i.CurrentStock), 0) AS totalStock
       FROM Items i
       LEFT JOIN Categories c ON i.CategoryID = c.CategoryID
       WHERE i.CompanyID = ?
       GROUP BY c.CategoryID, c.CategoryName
       ORDER BY itemCount DESC
       LIMIT 8`,
      [companyId]
    );

    // 5. Recent Activity Feed (Admin only, and only this company's records —
    //    record IDs like "Item01" repeat across companies)
    let recentActivity: RecentActivityEntry[] = [];
    if (ctx.user.role === 'Admin') {
      recentActivity = await query<RecentActivityEntry>(
        `SELECT 
           a.AuditID,
           a.TableName,
           a.RecordID,
           a.ActionType,
           a.FieldName,
           a.OldValue,
           a.NewValue,
           a.ChangedAt,
           COALESCE(u.Name, 'System') AS ChangedByName
         FROM AuditLog a
         LEFT JOIN Users u ON a.ChangedByUserID = u.UserID
         WHERE a.CompanyID = ?
         ORDER BY a.ChangedAt DESC
         LIMIT 10`,
        [companyId]
      );
    }

    const data: DashboardData = {
      totalItems: items?.count ?? 0,
      totalQCTemplates: qc?.count ?? 0,
      inspectionsThisMonth: inspections?.count ?? 0,
      inspectionTrend,
      inspectionTrendTotal,
      lowStockItems: lowStockItems || [],
      recentActivity,
      stockAnalytics: {
        health: {
          inStockCount,
          lowStockCount,
          outOfStockCount,
          notTrackedCount,
          totalTrackedItems: items?.count ?? 0,
        },
        categories: categoryDistribution || [],
      },
    };

    return NextResponse.json(data);
  } catch (error) {
    return errorResponse(error);
  }
});
