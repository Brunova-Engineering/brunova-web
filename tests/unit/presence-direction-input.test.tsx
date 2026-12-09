import { sameDirectionValue } from "@/lib/presence-direction-controls"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useState } from "react"
import { afterEach, describe, expect, it } from "vitest"
import { DirectionFieldInput } from "@/components/presence/direction-field-input"
import type { DirectionField } from "@/lib/presence-editorial"
function Input({ field, initial }: { field: DirectionField; initial: string }) {
  const [value, setValue] = useState(initial)
  return (
    <>
      <DirectionFieldInput
        field={field}
        channel="INSTAGRAM"
        value={value}
        onChange={setValue}
      />
      <output data-testid="value">{value}</output>
    </>
  )
}
afterEach(cleanup)
describe("guided channel configuration", () => {
  it("replaces the native priority dropdown with visible radio choices", () => {
    render(<Input field="priority" initial="Alta" />)
    expect(screen.queryByRole("combobox")).toBeNull()
    expect(screen.getByRole("radio", { name: "Alta" })).toBeChecked()
    fireEvent.click(screen.getByRole("radio", { name: "Normal" }))
    expect(screen.getByRole("radio", { name: "Normal" })).toBeChecked()
    expect(screen.getByTestId("value")).toHaveTextContent("Normal")
  })
  it("supports arrow keys and roving focus for single choices", () => {
    render(<Input field="priority" initial="Alta" />)
    fireEvent.keyDown(screen.getByRole("radio", { name: "Alta" }), {
      key: "ArrowRight",
    })
    expect(screen.getByRole("radio", { name: "Normal" })).toBeChecked()
    expect(screen.getByRole("radio", { name: "Normal" })).toHaveFocus()
  })
  it("changes language without losing region, and vice versa", () => {
    render(
      <Input field="language" initial="Español · México y Latinoamérica" />,
    )
    fireEvent.click(screen.getByRole("radio", { name: "Inglés" }))
    expect(screen.getByTestId("value")).toHaveTextContent(
      "Inglés · México y Latinoamérica",
    )
    fireEvent.click(screen.getByRole("radio", { name: "Global" }))
    expect(screen.getByTestId("value")).toHaveTextContent("Inglés · Global")
  })
  it("selects several channel-appropriate formats and keeps existing custom choices", () => {
    render(<Input field="formats" initial="Reel · Mi formato propio" />)
    expect(
      screen.getByRole("checkbox", { name: /Mi formato propio/ }),
    ).toBeChecked()
    fireEvent.click(screen.getByRole("checkbox", { name: /Carrusel/ }))
    expect(screen.getByTestId("value")).toHaveTextContent(
      "Reel · Mi formato propio · Carrusel",
    )
    fireEvent.click(screen.getByRole("checkbox", { name: /Reel/ }))
    expect(screen.getByTestId("value")).toHaveTextContent(
      "Mi formato propio · Carrusel",
    )
    expect(screen.queryByRole("checkbox", { name: /Texto corto/ })).toBeNull()
  })
  it("adds an optional custom choice without forcing everyone to type", () => {
    render(<Input field="topics" initial="Datos confiables" />)
    expect(screen.queryByRole("textbox")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "+ Añadir opción" }))
    fireEvent.change(
      screen.getByRole("textbox", { name: "Nombre de la opción" }),
      {
        target: { value: "Relevos entre equipos" },
      },
    )
    fireEvent.click(screen.getByRole("button", { name: "Añadir" }))
    expect(
      screen.getByRole("checkbox", { name: /Relevos entre equipos/ }),
    ).toBeChecked()
    expect(screen.queryByRole("textbox")).toBeNull()
  })
})

it("does not treat reordering the same selected formats as an unsaved change", () => {
  expect(
    sameDirectionValue("formats", "Reel · Carrusel", "Carrusel · Reel"),
  ).toBe(true)
  expect(sameDirectionValue("formats", "Reel", "Carrusel · Reel")).toBe(false)
})
