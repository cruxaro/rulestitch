# Security and data handling

The Node server binds to 127.0.0.1 and validates the expected Host header. It serves fixed static files over GET and HEAD. Imported files and reports are created inside the browser. The application loads local assets exclusively.

Project imports have strict UTF-8 and byte limits, allowlisted fields, bounded trees, tag and CSS property allowlists, and typed values. The component grammar cannot express executable scripts, asset URLs, arbitrary stylesheets, HTML fragments or arbitrary attributes. Text enters previews through DOM text nodes.

The two preview frames retain same-origin access so the parent can populate the validated DOM and read computed values. Both use an iframe sandbox and a preview-specific content security policy. Scripts, nested frames and network resource directives are disabled in the preview. The parent generates CSS rules from the validated grammar in the frame CSS object model.

An exported JSON report includes token values, element IDs, and the user agent. Share proprietary design data only with intended recipients. Report issues privately with a synthetic bundle.
