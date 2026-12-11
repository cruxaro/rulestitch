# Rulestitch design

A design system maintainer can review a token revision against the same component structure. The primary workflow imports a component bundle and two token sets, chooses a theme, state and viewport, then inspects the dependency evidence and computed changes.

## Sources

- DTCG describes typed values, nested groups and references between tokens. Rulestitch uses an explicit subset for color, number and dimension tokens, with local theme overlays. [Design Tokens Format Module](https://www.designtokens.org/tr/2025.10/format/)
- CSS custom properties inherit and resolve before a consuming declaration uses them. Browser-computed properties expose the result after CSS resolution. [CSS Custom Properties Level 1](https://www.w3.org/TR/css-variables/) · [getComputedStyle](https://developer.mozilla.org/en-US/docs/Web/API/Window/getComputedStyle)
- Rendering through the same browser provides a controlled comparison. Fonts and platform rendering can change between environments, so reports are scoped to the current browser and viewport. [Playwright visual comparisons](https://playwright.dev/docs/test-snapshots)
- A frame can retain same-origin read access while blocking scripts. Static sandbox and content security policy complement the bounded component grammar. [iframe sandbox](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe#sandbox) · [CSP style policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/style-src)

## Model

A project contains the component tree and ordered rules, named viewport widths, and two token snapshots. A named theme overlays each snapshot before aliases are resolved. Each alias has one typed target, and the resolver reports missing tokens, incompatible types and cycles. CSS exposes the resulting token namespace with generated custom property names. Token properties are declared at the frame root, so components and descendants inherit the same scope.

The component format allows a fixed vocabulary of tags, properties and values. It has no script, URL, markup, template, or file-reference field. Both previews use the same tree and rule list. State selects applicable rules, then actual CSS media queries apply at the selected frame width. The importer bounds the file, tree and rule sizes and validates each supported context before accepting the project.

## Evidence

The winning rule is determined by source order after state and width conditions apply. Generated selectors share specificity and only match their declared element. A binding row records an element, property, token and full alias chain. It also shows the effective value on each side. A token graph reports changed leaves and aliases, including aliases rewired to equivalent values.

The browser independently reports resolved style values and element rectangles. Changed positions, dimensions and visibly separated child bands are observations. A set of effective changes in direct bindings supplies context for interpreting those observations. A moved element without a recorded direct change is an indirect effect within this comparison. The report does not assign a unique cause when several bindings change together.

The synthetic example changes the toolbar gap from 8 px to 30 px. At 440 px the same four controls move from one row to two through normal browser flex wrapping. At 640 px they fit on one row with both token versions. A separate bundle lets reviewers import their own component-shaped data through the supported format and inspect an unrelated change.

## Boundary

The loopback service supplies fixed static files. All user documents are read in the browser. A trusted parent places validated elements into two same-origin frames with scripts disabled, and creates generated CSS through the CSS object model. Each frame has a restrictive policy that blocks scripts, stylesheet loads, images, network connections and nested frames. The parent uses text nodes for imported text and excludes HTML parsing and arbitrary CSS.
