"use client"

import * as React from "react"
import { Clock } from "lucide-react"

import { cn } from "@/lib/utils"
import { completeTime, formatTypedTime, nowTimeIST } from "@/lib/time"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

// Times travel through the app as 24-hour "HH:mm" strings, whatever the computer's clock format is.

const two = (n: number) => String(n).padStart(2, "0")
const HOURS = Array.from({ length: 24 }, (_, i) => two(i))
const MINUTES = Array.from({ length: 60 }, (_, i) => two(i))
const isFull = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v)

/** One scrolling list of hours or minutes. It opens with the chosen (or current) value in the middle. */
function Column({
  label,
  options,
  selected,
  anchor,
  onPick,
}: {
  label: string
  options: string[]
  selected: string
  anchor: string
  onPick: (value: string) => void
}) {
  const centre = React.useCallback((list: HTMLDivElement | null) => {
    const item = list?.querySelector<HTMLElement>("[data-anchor=true]")
    if (list && item) list.scrollTop = item.offsetTop - list.clientHeight / 2 + item.offsetHeight / 2
  }, [])

  return (
    <div className="flex flex-col">
      <p className="border-b py-1.5 text-center text-xs font-medium text-muted-foreground">{label}</p>
      <div ref={centre} role="group" aria-label={label} className="relative h-40 w-24 overflow-y-auto p-1">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === selected}
            data-anchor={option === anchor}
            onClick={() => onPick(option)}
            className={cn(
              "block w-full rounded-md py-1.5 text-center text-sm tabular-nums outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
              option === selected ? "bg-primary font-medium text-primary-foreground" : "hover:bg-accent"
            )}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  )
}

interface TimePickerProps {
  /** "HH:mm", or "" for no time */
  value: string
  onChange: (value: string) => void
  id?: string
  placeholder?: string
  disabled?: boolean
  invalid?: boolean
  className?: string
}

function TimePicker({ value, onChange, id, placeholder = "Select time", disabled = false, invalid = false, className }: TimePickerProps) {
  const [open, setOpen] = React.useState(false)
  const full = isFull(value)
  const hour = full ? value.slice(0, 2) : ""
  const minute = full ? value.slice(3) : ""
  const now = open ? nowTimeIST() : ""

  const changeOpen = (next: boolean) => {
    // a half-typed time is filled out when the picker is closed
    if (!next && value && completeTime(value) !== value) onChange(completeTime(value))
    setOpen(next)
  }

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          disabled={disabled}
          data-invalid={invalid || (value !== "" && !open && !full)}
          data-empty={!value}
          className={cn(
            "flex h-9 w-full min-w-0 items-center gap-2 rounded-md border border-input bg-transparent px-3 text-left text-xs tabular-nums shadow-xs outline-none transition-[color,box-shadow] md:text-sm dark:bg-input/30",
            "hover:border-ring/60 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
            "data-[invalid=true]:border-destructive data-[invalid=true]:ring-destructive/20",
            "data-[empty=true]:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
            className
          )}
        >
          <Clock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="truncate">{value || placeholder}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-(--radix-popover-content-available-height) w-auto overflow-y-auto rounded-xl p-0 shadow-lg"
        collisionPadding={8}
        // on a phone, do not throw the keyboard up over the lists
        onOpenAutoFocus={(e) => {
          if (window.matchMedia("(pointer: coarse)").matches) e.preventDefault()
        }}
      >
        <div className="border-b p-2">
          <input
            aria-label="Type the time, 24-hour"
            value={value}
            inputMode="numeric"
            autoComplete="off"
            placeholder="Type HH:mm"
            maxLength={5}
            onChange={(e) => onChange(formatTypedTime(e.target.value))}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return
              e.preventDefault()
              changeOpen(false)
            }}
            className="h-8 w-44 rounded-md border border-input bg-transparent px-2 text-center text-sm tabular-nums outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
          />
        </div>
        <div className="flex divide-x">
          <Column
            label="Hour"
            options={HOURS}
            selected={hour}
            anchor={hour || now.slice(0, 2)}
            onPick={(h) => onChange(`${h}:${minute || "00"}`)}
          />
          <Column
            label="Minute"
            options={MINUTES}
            selected={minute}
            anchor={minute || "00"}
            onPick={(m) => {
              onChange(`${hour || now.slice(0, 2)}:${m}`)
              setOpen(false)
            }}
          />
        </div>
        <div className="flex items-center justify-between border-t px-3 py-2 text-xs">
          <button
            type="button"
            onClick={() => {
              onChange(nowTimeIST())
              setOpen(false)
            }}
            className="rounded px-1.5 py-1 font-medium text-foreground transition-colors hover:bg-accent"
          >
            Now
          </button>
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange("")
                setOpen(false)
              }}
              className="rounded px-1.5 py-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={() => changeOpen(false)}
            className="rounded px-1.5 py-1 font-medium text-foreground transition-colors hover:bg-accent"
          >
            Done
          </button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

export { TimePicker }
