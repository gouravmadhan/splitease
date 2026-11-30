import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DateField, SelectField } from "../src/components/ui/fields";
import { GroupSelect } from "../src/components/ui/extra";

const noop = () => {};
const html = (el: JSX.Element) => renderToStaticMarkup(el);
const selectTag = (h: string) => h.match(/<select[^>]*>/)![0]; // the label above always has its own muted colour, so inspect the <select> itself

describe("DateField", () => {
  it("shows a visible label and placeholder when empty, on top of a native date input", () => {
    const h = html(<DateField label="From date" placeholder="Select from date" value="" onChange={noop} clearable />);
    expect(h).toContain("From date");
    expect(h).toContain("Select from date");
    expect(h).toContain('type="date"');
    expect(h).toContain("text-muted");          // placeholder styling, not confused with a value
    expect(h).not.toContain("Clear From date"); // nothing to clear yet
  });
  it("shows the chosen date instead of the placeholder, with a clear button", () => {
    const h = html(<DateField label="From date" placeholder="Select from date" value="2026-11-25" onChange={noop} clearable />);
    expect(h).toContain("25 Nov 2026");
    expect(h).not.toContain("Select from date");
    expect(h).toContain("Clear From date");
  });
  it("required date fields have no clear button", () => {
    expect(html(<DateField label="Expense date" placeholder="Select expense date" value="2026-11-25" onChange={noop} />)).not.toContain("Clear");
  });
});

describe("SelectField", () => {
  it("shows the placeholder muted when empty and normal text once a value is chosen", () => {
    const empty = html(<SelectField label="Category" placeholder="All categories" value="" onChange={noop}><option>Food</option></SelectField>);
    expect(empty).toContain("All categories"); expect(empty).toContain("Category"); expect(selectTag(empty)).toContain("text-muted");
    const chosen = html(<SelectField label="Category" placeholder="All categories" value="Food" onChange={noop}><option>Food</option></SelectField>);
    expect(selectTag(chosen)).not.toContain("text-muted");
  });
  it("required selects cannot be set back to the placeholder", () => {
    const h = html(<SelectField required label="Paid by" placeholder="Select payer" value="" onChange={noop}><option>Gourav</option></SelectField>);
    expect(h).toMatch(/<option value="" disabled=""[^>]*>Select payer<\/option>/);
  });
  it("uses a meaningful placeholder per context (GroupSelect)", () => {
    const groups = [{ _id: "1", name: "Goa", emoji: "🏖️" }];
    expect(html(<GroupSelect all groups={groups} value="" onChange={noop} />)).toContain("All groups");
    expect(html(<GroupSelect groups={groups} value="" onChange={noop} />)).toContain("Select group");
  });
});
