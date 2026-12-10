"use client"
import { useState } from "react"
import {
  choicesFor,
  choiceSeparator,
  splitChoices,
} from "@/lib/presence-direction-controls"
import { fieldNames, type DirectionField } from "@/lib/presence-editorial"

function Choices({
  label,
  options,
  selected,
  multiple = false,
  onChange,
  disabled,
  hideLabel = false,
}: {
  label: string
  options: string[]
  selected: string[]
  multiple?: boolean
  onChange: (values: string[]) => void
  disabled?: boolean
  hideLabel?: boolean
}) {
  return (
    <fieldset className="direction-choices" disabled={disabled}>
      <legend className={hideLabel ? "sr-only" : undefined}>{label}</legend>
      <div
        role={multiple ? "group" : "radiogroup"}
        aria-label={label}
        className="direction-choices__options"
      >
        {options.map((option, index) => {
          const active = selected.includes(option)
          return (
            <button
              key={option}
              type="button"
              role={multiple ? "checkbox" : "radio"}
              aria-checked={active}
              tabIndex={
                multiple ||
                active ||
                (!selected.some((value) => options.includes(value)) &&
                  index === 0)
                  ? 0
                  : -1
              }
              onKeyDown={(event) => {
                if (
                  multiple ||
                  ![
                    "ArrowLeft",
                    "ArrowRight",
                    "ArrowUp",
                    "ArrowDown",
                    "Home",
                    "End",
                  ].includes(event.key)
                )
                  return
                event.preventDefault()
                const offset = ["ArrowLeft", "ArrowUp"].includes(event.key)
                  ? -1
                  : 1
                const next =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? options.length - 1
                      : (index + offset + options.length) % options.length
                onChange([options[next]!])
                const buttons =
                  event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
                    'button[role="radio"]',
                  )
                buttons?.[next]?.focus()
              }}
              onClick={() =>
                onChange(
                  multiple
                    ? active
                      ? selected.filter((value) => value !== option)
                      : [...selected, option]
                    : [option],
                )
              }
            >
              {multiple && (
                <span className="direction-choices__check" aria-hidden="true">
                  {active ? "✓" : "+"}
                </span>
              )}
              {option}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

export function DirectionFieldInput({
  field,
  channel,
  value,
  onChange,
  disabled,
}: {
  field: DirectionField
  channel: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}) {
  const [customOpen, setCustomOpen] = useState(false)
  const [custom, setCustom] = useState("")
  if (field === "language") {
    const parts = splitChoices(value)
    const language = parts[0] || "Español",
      region = parts[1] || "México y Latinoamérica"
    return (
      <div className="direction-choices__stack">
        <Choices
          label="Idioma"
          options={["Español", "Inglés", "Español e inglés"]}
          selected={[language]}
          disabled={disabled}
          onChange={([next]) => onChange([next, region].join(choiceSeparator))}
        />
        <Choices
          label="Región"
          options={[
            "México",
            "México y Latinoamérica",
            "Latinoamérica",
            "Estados Unidos",
            "Global",
          ]}
          selected={[region]}
          disabled={disabled}
          onChange={([next]) =>
            onChange([language, next].join(choiceSeparator))
          }
        />
      </div>
    )
  }
  const multiple = ["formats", "voice", "topics", "success"].includes(field)
  const selected = splitChoices(value),
    defaults = choicesFor(field, channel)
  const options = [...new Set([...defaults, ...selected])]
  return (
    <div className="direction-choices__stack">
      <Choices
        hideLabel
        label={fieldNames[field]}
        options={options}
        selected={selected}
        multiple={multiple}
        disabled={disabled}
        onChange={(values) => onChange(values.join(choiceSeparator))}
      />
      <p className="direction-choices__help">
        {multiple
          ? "Puedes elegir varias. Lo marcado ya viene pensado para este canal."
          : field === "priority"
            ? "Alta para el foco principal; normal para mantener constancia; baja como apoyo."
            : "Elige lo que encaje con este canal."}
      </p>
      {multiple && (
        <div className="direction-choices__custom">
          {customOpen ? (
            <div className="direction-choices__custom-form">
              <label htmlFor={`custom-${field}`}>Nombre de la opción</label>
              <input
                autoFocus
                id={`custom-${field}`}
                value={custom}
                maxLength={80}
                disabled={disabled}
                onChange={(event) => setCustom(event.target.value)}
              />
              <div className="direction-choices__custom-actions">
                <button
                  type="button"
                  disabled={disabled || !custom.trim()}
                  onClick={() => {
                    onChange(
                      [...new Set([...selected, custom.trim()])].join(
                        choiceSeparator,
                      ),
                    )
                    setCustom("")
                    setCustomOpen(false)
                  }}
                >
                  Añadir
                </button>
                <button type="button" onClick={() => setCustomOpen(false)}>
                  No añadir
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={disabled}
              onClick={() => setCustomOpen(true)}
            >
              + Añadir opción
            </button>
          )}
        </div>
      )}
    </div>
  )
}
