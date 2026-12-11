# Import and report formats

Import files are UTF-8 JSON, at most 1,000,000 bytes. Use the [complete service notice](../examples/notice.json) as a starting point.

## Project bundles

| Field | Content |
| --- | --- |
| `version` | Integer `1` |
| `title` | Project display name, up to 80 characters |
| `baseline`, `candidate` | Each has `tokens` and optional `themes` |
| `breakpoints` | Up to 12 named viewport records with `id`, `name`, and integer `width` from 240 to 1200 px |
| `components` | Up to 16 declarative component records |

A snapshot uses a nested token document. A group can set `$type` for its descendants. Each leaf has a `$value` and either its own type, an inherited type or a whole-value reference. A reference is a token path in braces, such as `"{tone.card}"`.

- **Color** accepts three-, six-, or eight-digit hexadecimal values, or an sRGB object with `colorSpace`, three normalized `components`, and optional `alpha`. The importer normalizes sRGB channels to eight bits.
- **Dimension** accepts an object with finite `value` and `unit` of `px` or `rem`, at most 2,000 px or 50 rem.
- **Number** accepts a finite nonnegative raw number up to 2,000. Properties such as font weight and opacity apply narrower constraints.

A snapshot can overlay up to 12 theme names. Each theme contains a partial token document. The same selected theme is applied to both sides, with the base document used when a side omits that theme. A resolved theme contains at most 320 tokens. Missing, cyclic and incompatible aliases are rejected. Group nesting is limited to 12.

```json
{
  "size": {
    "$type": "dimension",
    "step": { "$value": { "value": 8, "unit": "px" } },
    "toolbar-gap": { "$value": "{size.step}" }
  }
}
```

Standalone token imports replace a snapshot's base token document. Themes remain attached to that snapshot. The whole project is validated before an import changes the active comparison. DTCG metadata fields `$schema`, `$description` and `$extensions` are ignored where supported. The supported value grammar is a subset of DTCG. Composite values, group extensions, root tokens, token interpolation, arbitrary units and external references are outside the format.

## Components and rules

A component provides `id`, `name`, `states` (one to 12 records with `id` and `name`), `tree`, and `rules`. IDs use lowercase letters, digits and single hyphens and start with a letter. Each tree element has `id`, `tag` and optional `text` and `children`. Supported tags are `div`, `section`, `header`, `nav`, `h2`, `h3`, `p`, `span`, `strong`, `button`, `ul` and `li`. Text is plain text, at most 180 characters. The full tree has up to 100 elements and 12 levels.

A rule targets one element. It provides `node`, `styles` and optional `when`. Conditions can include `state`, `minWidth` and `maxWidth`. Width ranges are inclusive. A later matching rule wins for the same element and property.

```json
{
  "node": "toolbar",
  "when": { "state": "normal", "maxWidth": 560 },
  "styles": { "display": "flex", "flex-wrap": "wrap", "column-gap": "{size.toolbar-gap}" }
}
```

Each component has up to 180 rules. The allowed style groups are:

- Dimensions for width, height, their min/max bounds, padding and margin longhands, row and column gaps, border width and radius, font size, and letter spacing. Static values use `px`, `rem`, or percentages where applicable.
- Color for text, background, and border. Static values can also use `transparent`.
- Numbers for flex grow/shrink, font weight, line height, and opacity.
- Enumerated CSS keywords for display, flex direction/wrap, alignment, text alignment, white space, and border style.

The browser supplies inheritance, text metrics, wrapping and layout. States are named style contexts chosen in the inspector. Component buttons are inert preview controls. Asset URLs, executable code, arbitrary CSS, arbitrary DOM attributes and HTML strings are outside the format.

## Impact report

A version 1 report includes the comparison context, both resolved token graphs, winning token bindings, measured changes and custom property values independently observed at the frame root. Token chains are ordered from the referenced token to its literal source. The winning rule number refers to the one-based position in the component's source rule array. Rectangles use CSS pixels relative to the preview surface, including movement of the outermost element. **Vertical child bands** counts separated bands of non-empty child rectangles in a horizontal flex container. The toolbar fixture uses equal-height children, where those bands correspond to flex rows.

Each token record has one ID and contains its before and after definitions when present. Follow a definition's `target` to the same side of the referenced token record to reconstruct its chain. A winning binding stores its token ID and effective before and after CSS values. This keeps the export size proportional to the token definitions and winning bindings.
