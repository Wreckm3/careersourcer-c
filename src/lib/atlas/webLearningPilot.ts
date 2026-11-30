/** Authored learning material. Not an AI response, certification or server entitlement. */
export type WebModule = {
  id: string; title: string; minutes: number; objectives: readonly string[];
  teaching: readonly string[]; example: string; walkthrough: readonly string[];
  practice: string; checks: readonly string[]; question: string; answer: string;
  recovery: string; evidence: string;
};
export const WEB_MODULES: readonly WebModule[] = [
  {
    id: "semantic-html", title: "Structure a useful business page", minutes: 35,
    objectives: ["Distinguish an element, attribute and text content", "Create a semantic document with meaningful headings and links"],
    teaching: [
      "A browser parses HTML into a tree of elements. Tags mark the start and end of elements; attributes supply extra information. A link's href is its destination. An image's alt describes its useful content, and an empty alt is appropriate for purely decorative images.",
      "The head contains page metadata; the body contains the page people interact with. The main element identifies the primary content, nav groups major navigation links, and headings describe sections. Use a descriptive title and a logical heading hierarchy, not headings chosen for visual size.",
      "Save a plain text file as index.html, not index.html.txt. Relative paths resolve from the current document's location. A link to #services jumps to an element whose id is services. No hosting or paid tools are needed for local practice. Use fictional business details rather than your address or phone number."
    ],
    example: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Example Bike Repair</title>
</head>
<body>
  <header><h1>Example Bike Repair</h1></header>
  <nav><a href="#services">Services</a></nav>
  <main><section id="services">
    <h2>Services</h2><p>Tyre checks and repairs.</p>
  </section></main>
  <footer>Fictional practice business</footer>
</body>
</html>`,
    walkthrough: ["Create index.html in a new folder and open it in a browser.", "Click Services; verify the URL ends in #services.", "Change the heading and add a second section with a unique id; refresh to observe the change."],
    practice: "Without copying the example verbatim, create a fictional tailoring shop page with a services section, opening-hours section and working internal navigation.",
    checks: ["The browser tab has a meaningful title.", "A main heading and two logical section headings exist.", "Each internal link reaches its own unique target.", "No personal information or external dependencies are needed."],
    question: "What is the difference between href=\"#hours\" and id=\"hours\"?", answer: "href identifies a destination; id names the element that can be targeted. They must match for an internal link to work.",
    recovery: "If the browser shows raw tags or the file does not open, inspect its extension. If a link does nothing, compare the fragment with the target id exactly.",
    evidence: "Keep the HTML file and record the two link tests. Explain one semantic element in your own words."
  },
  {
    id: "responsive-css", title: "Make the layout work on small screens", minutes: 45,
    objectives: ["Explain the box model and responsive widths", "Use grid, spacing and a media query without horizontal overflow"],
    teaching: ["CSS selectors identify elements; declarations change their presentation. The cascade decides between competing declarations. When rules have equal importance and specificity, the later rule wins. Keep selectors simple and group related styles.", "Every box has content, padding, border and margin. With border-box sizing, declared width includes padding and border. A max-width limits a container without forcing a small viewport to scroll. Avoid fixed pixel widths for entire pages.", "Grid can arrange cards into columns. Start with one column, then add columns only when the viewport has enough space. Test keyboard focus and text readability as well as appearance."],
    example: `* { box-sizing: border-box; }
body { margin: 0; font: 1rem/1.6 system-ui, sans-serif; }
main { width: 100%; max-width: 64rem; margin: auto; padding: 1rem; }
.services { display: grid; gap: 1rem; grid-template-columns: 1fr; }
.card { border: 1px solid #777; border-radius: .5rem; padding: 1rem; }
a:focus-visible { outline: 3px solid #164eaa; outline-offset: 3px; }
@media (min-width: 42rem) {
  .services { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}`,
    walkthrough: ["Save the example as styles.css and link it inside the HTML head with <link rel=\"stylesheet\" href=\"styles.css\">.", "Wrap two service articles in a div with class services; give each article class card.", "Resize the browser from narrow to wide; confirm the column count changes without horizontal scrolling."],
    practice: "Style the fictional tailoring shop with three cards, a readable colour palette and a responsive services grid. Add a visible keyboard focus indicator.",
    checks: ["No horizontal scroll at 320px or 375px viewport width.", "Cards display in one column on narrow screens and two on wide screens.", "Text remains readable at 200% zoom; keyboard links show focus.", "Use consistent spacing rather than arbitrary positioning."],
    question: "Why is max-width: 64rem safer than width: 64rem on a narrow phone?", answer: "A maximum width caps growth without forcing the box to exceed the available width. A fixed width can cause overflow.",
    recovery: "If rules do not apply, check the stylesheet path and class names in DevTools. If overflow persists, inspect fixed widths and long unbroken strings.",
    evidence: "Keep the CSS and screenshots at two viewport widths; describe one layout bug you fixed."
  },
  {
    id: "javascript-events", title: "Build interaction with JavaScript", minutes: 45,
    objectives: ["Explain DOM selection, events and state", "Implement a small interaction without unsafe HTML insertion"],
    teaching: ["The DOM is the browser's representation of a document. JavaScript can select an element, read values and update its state. A variable declared with const cannot be reassigned; let can be reassigned when state changes.", "An event handler runs when an event occurs, rather than immediately when registered. Use addEventListener for clicks. A button already supports keyboard activation, unlike a generic div with a click handler.", "Use textContent to place plain text in an element instead of injecting user-controlled HTML. The hidden property toggles visibility; aria-expanded tells assistive technology whether a disclosure is open. A script loaded with defer runs after HTML parsing."],
    example: `<!-- In the body -->
<button id="toggle" aria-expanded="false" aria-controls="details">Show details</button>
<p id="details" hidden>Repairs are assessed before pricing.</p>
<script>
  const button = document.getElementById('toggle');
  const details = document.getElementById('details');
  button.addEventListener('click', () => {
    const open = details.hidden;
    details.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    button.textContent = open ? 'Hide details' : 'Show details';
  });
</script>`,
    walkthrough: ["Place the snippet after the service cards, then open the page.", "Activate the button twice with the mouse and twice using the keyboard.", "Inspect aria-expanded and hidden in DevTools; verify that the visible state agrees with the label."],
    practice: "Create an independently written disclosure for a fictional shop's repair or service policy. Use a button, synchronize its label and accessible state, and test repeated clicks.",
    checks: ["Initial state is correct.", "Repeated activation opens and closes reliably.", "Keyboard activation works and aria-expanded matches visibility.", "No console errors or innerHTML injection."],
    question: "Why does addEventListener('click', handler) use handler rather than handler()?", answer: "Passing the function registers it for later. Calling handler() runs it immediately and passes its return value instead.",
    recovery: "A null element usually means the id is wrong or the script ran before the element existed. Check the console and the matching HTML id.",
    evidence: "Keep your own script and a four-case interaction test log. Explain how the visible state changes."
  },
  {
    id: "forms-validation", title: "Validate input without collecting real customer data", minutes: 40,
    objectives: ["Use accessible labels and native constraints", "Distinguish client-side validation from secure server processing"],
    teaching: ["A label's for attribute matches an input's id. This improves accessibility and makes the label clickable. The required and type attributes allow the browser to check common mistakes before submit.", "A submit event represents an attempt to submit a form, not proof of successful delivery. preventDefault stops the default navigation. A local demonstration can show feedback without transmitting any information.", "Client-side validation improves usability, but a real backend must independently validate input, apply authorization and rate limits, and handle data lawfully. Never claim a message was sent unless the server actually confirmed it."],
    example: `<form id="quote">
  <label for="service">Service</label>
  <select id="service" required>
    <option value="">Choose a service</option>
    <option value="repair">Repair</option>
  </select>
  <button type="submit">Check request</button>
</form>
<p id="feedback" role="status"></p>
<script>
  const form = document.getElementById('quote');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    document.getElementById('feedback').textContent =
      'Local demo checked. Nothing was sent.';
  });
</script>`,
    walkthrough: ["Try to submit without choosing a service; observe native validation.", "Choose Repair, submit and inspect the local confirmation.", "Open the browser Network panel and verify that the demonstration sends no form data."],
    practice: "Build a fictional shop service selector and a required quantity field with min=1 and max=10. Show honest local-only feedback. Do not request names, emails or phone numbers.",
    checks: ["Every field has an associated label.", "Empty, below-minimum and above-maximum inputs are blocked.", "Valid input produces local feedback with no network submission.", "No claim of delivery or payment is made."],
    question: "Can a backend trust an input because the browser used required and min?", answer: "No. Clients can bypass browser validation; the server must enforce its own constraints and security checks.",
    recovery: "If the page reloads, verify the submit listener and preventDefault call. If constraints do not work, check input type and attribute values.",
    evidence: "Keep the form code and a four-case test log including the Network panel observation."
  },
  {
    id: "debugging-release", title: "Debug, test and prepare a release", minutes: 50,
    objectives: ["Use a repeatable reproduce-inspect-fix-retest cycle", "Prepare a static site for authorized publication"],
    teaching: ["A reproducible bug report records the steps, expected result, actual result and environment. Inspect the browser Console for script errors, Elements for markup and CSS, and Network for failed files. Fix one cause at a time and retest the original failure.", "A useful release checklist includes navigation, keyboard operation, responsive layouts, readable text, asset paths and honest form behaviour. Test locally before publishing. A static host serves files; it does not automatically add a database or a working contact service.", "Publication makes content accessible beyond your device. Use fictional or authorized content, no secrets or private details. If you lack a suitable account or permission, keep a local release folder and ask a reviewer to test it. Do not claim local preview is a public deployment."],
    example: `Broken: <link rel="stylesheet" href="Style.css">
Actual filename: styles.css
Fix: <link rel="stylesheet" href="styles.css">
Expected: stylesheet loads and layout changes
Test: reload, inspect Network for a successful stylesheet request`,
    walkthrough: ["Make a backup of your project folder; deliberately misspell the CSS filename in the link.", "Observe the missing styling and find the failed request, then restore the correct path.", "Retest links, disclosure, form and small-screen layout; record results and unresolved issues."],
    practice: "Find and repair one deliberate HTML, CSS and JavaScript error in a disposable copy. Produce a release checklist for the original project.",
    checks: ["Three errors are reproduced, diagnosed and retested.", "Asset paths are relative and filenames match case.", "No console errors during the documented test flow.", "Release includes only authorized or fictional content and explains form limitations."],
    question: "Why might a page work locally on Windows but lose images after hosting?", answer: "Some local filesystems ignore filename case while many hosts do not. Incorrect paths or capitalization can fail after deployment.",
    recovery: "When overwhelmed, isolate the failing feature in a tiny example, fix it there, and reintroduce it to the project.",
    evidence: "Keep the release folder and a test log with expected/actual results and fixes. Public hosting is optional."
  },
  {
    id: "independent-capstone", title: "Deliver an independent business-site prototype", minutes: 120,
    objectives: ["Translate a brief into testable requirements", "Combine HTML, CSS, JavaScript and release checks independently"],
    teaching: ["A brief defines the audience, problem, deliverables and acceptance criteria. For a small business site, prioritize clear services, navigation, accurate information and accessibility before animation or extra features.", "Separate a prototype from a production service. A prototype may simulate inquiries; a live business website requires authorized content, secure processing where applicable, a tested contact method, hosting and maintenance responsibilities.", "Independent evidence matters more than finishing a checklist. Explain the implementation, reproduce your tests and make a new change without relying on a copied answer. A reviewer can verify your work; self-checks alone do not establish readiness for paid work."],
    example: `Fictional brief: a bicycle repair shop needs a simple service website.
Deliverable: responsive static page; service list; accessible disclosure; local-only request demo.
Acceptance: navigation works; keyboard accessible; no overflow at 320px; no console errors; no personal data sent.
Out of scope: live bookings, payments, analytics, customer database.`,
    walkthrough: ["Write your own short brief for a different fictional business and sketch two layouts.", "Build from a blank folder, using earlier lessons only as references; then run the release tests.", "Ask a trusted reviewer to try the site and request a small change. Record what you changed and why."],
    practice: "Create an original responsive fictional business prototype. Include a readme describing scope, tests, limitations and next steps. Do not contact real businesses as part of the exercise.",
    checks: ["Requirements map to working features and documented tests.", "Responsive, keyboard and interaction checks pass.", "No secrets, unauthorized content or misleading contact confirmation.", "Learner can explain the code and implement one unseen change.", "A reviewer can reproduce the results; unresolved issues are documented."],
    question: "Does a working static prototype prove you can accept any commercial website contract?", answer: "No. Real contracts require scope, security, accessibility, maintenance, lawful data handling and demonstrated ability to deliver the specific work.",
    recovery: "Reduce the scope to the smallest working page, then add one tested feature at a time. Return to the relevant module for gaps.",
    evidence: "Keep the source folder, readme, test log, reviewer feedback and independent change. This is a portfolio prototype, not a credential or income promise."
  },
];

/** Presentation-only gate. Static bundled text is not a secure premium-content boundary. */
export function webPilotAccess(input: { enabled: boolean; branchId: string | null; starterIds: readonly string[]; completedIds: readonly string[]; tier: string; loading: boolean; signedIn: boolean }): "hidden" | "preview" | "full" {
  if (!input.enabled || !input.signedIn || input.loading || input.branchId !== "web-development") return "hidden";
  if (input.starterIds.length !== 5 || new Set(input.starterIds).size !== 5 || !input.starterIds.every(id => input.completedIds.includes(id))) return "hidden";
  if (input.tier === "free") return "preview";
  return ["builder", "professional", "elite"].includes(input.tier) ? "full" : "hidden";
}
