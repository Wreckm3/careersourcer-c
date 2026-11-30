import type { LearningModule, LearningModuleEntry, LearningTrack } from "./learningEngine";

/** Authored draft practice. Registering a frontend track does not register a reviewed database curriculum. */
type Draft = LearningModule & { skills: readonly string[]; prerequisites: readonly string[]; exampleKind?: "code" | "text" };
function makeTrack(branchId: string, title: string, starterIds: readonly string[], equipmentGuidance: string, drafts: readonly Draft[]): LearningTrack {
  const modules: LearningModuleEntry[] = drafts.map(({ skills, prerequisites, exampleKind = "text", ...lesson }) => ({
    lesson, skills, prerequisites, exampleKind,
    criteria: lesson.checks.map((description, i) => ({ id: `${lesson.id}-criterion-${i + 1}`, description })),
  }));
  return { branchId, title, version: 1, starterIds, equipmentGuidance, modules };
}

export const GRAPHIC_DESIGN_TRACK = makeTrack("graphic-design", "Graphic Design", ["design-1", "design-2", "design-3", "design-4", "design-5"],
  "Paper and pencil work for layout exercises. Use a free editor that can export PNG or PDF if available; save editable work locally. Use your own or appropriately licensed assets.", [
  {
    id: "design-brief-hierarchy", title: "Turn a brief into a clear poster", minutes: 40,
    skills: ["visual-hierarchy", "design-brief", "alignment"], prerequisites: [],
    objectives: ["Translate audience and message into a focal point", "Use size, contrast, alignment and spacing deliberately"],
    teaching: ["A brief explains who the work is for, what they need to understand and what action they should take. A poster is a communication tool, not a collection of decorations. Write the message before choosing colours or fonts.", "Visual hierarchy gives the reader an order: headline, useful details, action. Contrast can come from size, weight, colour or empty space. Alignment creates relationships between elements; proximity groups related information. A common margin keeps the layout coherent.", "Sketch before opening an editor. Work with rectangles and text labels first; if the message is unclear without effects, more decoration will not fix it."],
    example: "Fictional book swap: large headline BOOK SWAP; smaller line Saturday, 10 AM; location Community Hall; one call to action Bring one book. Align the text to a shared left margin and leave space around the headline.",
    walkthrough: ["Write the audience, message and action in three lines.", "Draw two thumbnail layouts with the same information but different focal points.", "Ask a willing peer or inspect the thumbnails yourself for five seconds; record the first two things noticed."],
    practice: "Design a poster for a fictional repair workshop. Create two layouts, choose one and explain how a reader finds the event details and action.",
    checks: ["The brief states the audience, message and intended action.", "Two distinct thumbnail layouts preserve the same information.", "The chosen layout has one clear focal point and consistently aligned related text.", "The selection is justified using an observed reading order."],
    question: "Why should you establish a focal point before adding effects?", answer: "A focal point gives the reader a starting point and supports the brief; effects should serve that hierarchy.",
    recovery: "Remove decoration, reduce competing large headings and align the remaining elements to a common grid.",
    evidence: "Keep the brief, both sketches, the selected layout and a short explanation of its reading order."
  },
  {
    id: "design-type-colour", title: "Build a readable type and colour system", minutes: 45,
    skills: ["typography", "colour-contrast", "readability"], prerequisites: ["design-brief-hierarchy"],
    objectives: ["Create a small consistent type scale and palette", "Evaluate readable text rather than relying on colour alone"],
    teaching: ["Type size, weight and line spacing signal importance. Start with one readable family and a few roles: heading, body and caption. Repeated roles should look consistent. Avoid lengthy all-caps body text and cramped line spacing.", "A palette can assign a background, foreground and accent. Dark text on light backgrounds or the reverse often helps, but test the actual contrast; hue difference alone does not establish readability. For digital normal text, a common accessibility target is at least 4.5:1 contrast; large text has a 3:1 target under WCAG AA.", "Use a second cue besides colour for important information, such as a label or shape. Review small exports at the size viewers will actually see."],
    example: "A fictional poster uses dark charcoal text on white, a single deep blue accent, a bold headline and regular body. The event date appears as text, not as a colour-coded dot alone.",
    walkthrough: ["Make heading, body and caption samples with a consistent scale.", "Choose three colours and check foreground/background contrast with a calculator or contrast checker; if unavailable, record a conservative dark-on-light choice as unverified.", "Apply the styles to the chosen poster and compare a thumbnail with the full-size version."],
    practice: "Create two palette/type variants for your poster. Choose the more readable version and provide measured contrast for the digital text where a checker is available.",
    checks: ["The design documents consistent heading, body and caption roles.", "Foreground and background colours are specified with their intended roles.", "Readability is checked at the intended viewing size with limitations recorded.", "Essential information is conveyed without relying on colour alone."],
    question: "Why is a bright accent not automatically readable?", answer: "Contrast depends on the foreground and background luminance; an intense hue may still have low contrast.",
    recovery: "Switch temporarily to dark text on white, increase spacing and rebuild the type scale before adding accents.",
    evidence: "Save both variants, palette values, type roles and contrast or readability notes."
  },
  {
    id: "design-brand-assets", title: "Create a consistent two-format campaign", minutes: 55,
    skills: ["brand-consistency", "layout-adaptation", "asset-export"], prerequisites: ["design-type-colour"],
    objectives: ["Adapt a visual identity to square and tall formats", "Separate editable source files from delivery exports"],
    teaching: ["A small visual identity is a set of repeatable decisions: typography, colour, spacing and image treatment. Consistency does not mean stretching a single design into every aspect ratio. Recompose the same hierarchy for each canvas.", "Raster files contain pixels; vector artwork describes shapes and can scale cleanly. PNG is useful for sharp digital graphics; JPEG is often useful for photos but may introduce compression artifacts. Keep your editable originals separate from final exports.", "Check the asset licence, attribution requirements and intended use. Use fictional brands or your own artwork; do not copy someone else's logo into a portfolio as if you created it."],
    example: "Fictional Maji Bike Repair: one 1080×1080 social tile and a 1080×1920 story layout. Both use the same headline style and colours, but the tall design places service details below the main image.",
    walkthrough: ["Create a small style sheet with colours, type roles and spacing.", "Make the square layout and then recompose it for the tall canvas without distorting artwork.", "Export both as PNG; reopen each at its intended size and check cropping and text."],
    practice: "Build square and tall campaign graphics for a fictional local service with the same message, two distinct compositions and a documented style sheet.",
    checks: ["Both layouts preserve the message and use the documented style system.", "The layouts are recomposed for their aspect ratios without stretched graphics.", "Delivery files have the intended dimensions and open correctly.", "Editable originals and asset ownership or licence notes are retained."],
    question: "Why retain the editable file after exporting a PNG?", answer: "The editable source preserves layers, text and layout decisions so revisions do not require recreating the graphic.",
    recovery: "Reduce content to the headline and action, then rebuild secondary details for the new canvas. Export again and inspect at actual size.",
    evidence: "Keep the style sheet, editable files, both PNGs and a brief export checklist."
  },
  {
    id: "design-portfolio-project", title: "Deliver an independent campaign brief", minutes: 85,
    skills: ["design-review", "portfolio-presentation", "independent-delivery"], prerequisites: ["design-brand-assets"],
    objectives: ["Deliver a coherent three-piece campaign", "Document an evidence-based revision and handoff"],
    teaching: ["An independent project starts with constraints: audience, deliverables, message and file sizes. Write these before drawing. Review against the brief rather than against the number of effects or hours spent.", "Feedback is useful when it identifies a specific problem. Ask what the reader thinks the message is, what action they see and what is difficult to read. Revise one problem at a time, compare before and after, and document your reasoning.", "A portfolio case study describes your role, the problem, choices and result. For fictional projects, label them as practice; do not invent client testimonials or impact figures."],
    example: "A fictional school art fair needs a poster, social tile and story. A review finds that the venue is hard to locate; the revision moves venue text next to the date. The final case study explains the change.",
    walkthrough: ["Create your own brief and three original layouts using the earlier skills.", "Record a self-review or consenting peer review against the brief and make at least one meaningful revision.", "Prepare a folder of source files, final exports and a short case study."],
    practice: "Independently design a three-piece campaign for a fictional community event or small business, without copying the examples. Deliver a brief, style sheet, final exports and documented revision.",
    checks: ["Three original deliverables meet the written brief and required dimensions.", "Typography, spacing and colour are consistent while layouts suit each format.", "A specific review finding and before-and-after revision are documented.", "The handoff includes editable sources, exports and accurate asset provenance."],
    question: "What makes a practice case study credible?", answer: "It clearly identifies the fictional context, your own decisions, evidence of testing and limitations, without invented outcomes.",
    recovery: "Return to the brief and prioritize the most important action. Simplify the weakest layout, then apply consistent roles across the other two.",
    evidence: "Keep the project folder, brief, three final exports, review notes, before-and-after images and case study."
  },
]);

export const ENTREPRENEURSHIP_TRACK = makeTrack("entrepreneurship", "Entrepreneurship", ["entre-1", "entre-2", "entre-3", "entre-4", "entre-5"],
  "A notebook or spreadsheet is enough. All prices and transactions in examples are fictional KSh amounts. No registration, borrowing, purchases, payment accounts or public sales are required for practice.", [
  {
    id: "entre-problem-evidence", title: "Investigate a problem before building", minutes: 40,
    skills: ["customer-discovery", "problem-validation", "interview-design"], prerequisites: [],
    objectives: ["Distinguish an assumption from evidence of a problem", "Define a specific customer and testable need"],
    teaching: ["A business hypothesis names a customer, a problem and a reason it matters. A product idea is not proof that someone needs it. Start with a narrow customer group and investigate what they do today.", "Ask neutral questions about past behaviour: When did this last happen? What did you try? What was difficult? Avoid asking whether someone likes your idea; politeness is not evidence of demand.", "Record anonymous observations and distinguish real conversations from fictional rehearsal. Participation must be voluntary; do not collect names, contact details or sensitive information. Three conversations can suggest a pattern, not establish a market size."],
    example: "Hypothesis: small repair shops lose track of unfinished jobs. Fictional interview note: a shop owner uses paper slips and reports a misplaced slip last week. This suggests a problem to investigate; it does not prove they will buy software.",
    walkthrough: ["Write one customer/problem hypothesis and two alternative explanations.", "Draft five neutral questions about past behaviour and existing alternatives.", "Rehearse with fictional answers or ask consenting familiar adults; label the source of each observation."],
    practice: "Investigate a fictional or safely observable local service problem. Summarize three observations or clearly labelled simulated interviews and identify what remains unknown.",
    checks: ["The hypothesis identifies a specific customer and problem.", "Questions investigate past behaviour without leading the respondent.", "Observations are anonymized and simulated evidence is labelled accurately.", "The conclusion distinguishes supported claims from untested assumptions."],
    question: "Does a person saying they like your idea establish willingness to pay?", answer: "No. Interest is weaker evidence than actual behaviour or a realistic purchase decision.",
    recovery: "Replace broad questions with a specific recent incident and ask what happened before discussing any solution.",
    evidence: "Keep the hypothesis, question list, anonymized or simulated notes and remaining assumptions."
  },
  {
    id: "entre-small-experiment", title: "Design a low-cost offer experiment", minutes: 45,
    skills: ["value-proposition", "experiment-design", "minimum-viable-product"], prerequisites: ["entre-problem-evidence"],
    objectives: ["Specify a narrow offer and measurable experiment", "Separate interest, intent and completed purchase"],
    teaching: ["A value proposition explains the customer, outcome and why the offer is useful. A minimum viable experiment tests an uncertain assumption with the smallest useful effort; it is not an excuse to mislead users about a product that does not exist.", "Define a test before running it: what you will show, who will review it, what you will measure and what result would change your decision. A prototype, sketch or role-play is enough for early practice.", "Do not take money or promise delivery for a simulated product. Record observations and limitations. A test with a tiny sample can guide the next experiment but cannot guarantee sales."],
    example: "A fictional repair-job tracker offers a daily list of pending jobs. Show a paper prototype to three willing adults and ask them to find the oldest pending job. Success threshold: at least two find it without a hint. This measures task usability, not revenue.",
    walkthrough: ["Choose the most uncertain assumption from your problem investigation.", "Sketch one simple offer or prototype and write a measurable success threshold.", "Run a self-test, fictional simulation or consenting review and record what actually happened."],
    practice: "Design and evaluate a no-spend prototype for your chosen customer problem. Decide whether to change the offer, repeat the experiment or investigate another assumption.",
    checks: ["The offer describes a specific customer, outcome and scope.", "The experiment has a stated hypothesis and measurable threshold before testing.", "The result distinguishes simulated feedback, interest and actual behaviour.", "The next decision follows from the recorded result and its limitations."],
    question: "Why define the success threshold before an experiment?", answer: "It reduces the temptation to reinterpret an inconvenient result as success after seeing the data.",
    recovery: "Shrink the offer to one task and one observable outcome. Remove unnecessary features and test the uncertain assumption directly.",
    evidence: "Save the offer statement, prototype, experiment plan, observations and next decision."
  },
  {
    id: "entre-unit-economics", title: "Calculate costs, contribution and break-even", minutes: 50,
    skills: ["unit-economics", "break-even", "cash-flow"], prerequisites: ["entre-small-experiment"],
    objectives: ["Calculate revenue, variable costs and contribution", "Explain why profit and cash timing differ"],
    teaching: ["Revenue equals price multiplied by units sold. Variable costs change with each unit; fixed costs apply to a period even if no units sell. Contribution per unit is price minus variable cost; it is not net profit because fixed costs still need to be covered.", "If contribution is positive, break-even units equal fixed costs divided by contribution, rounded up to a whole unit. If contribution is zero or negative, more sales do not cover fixed costs. Include fees, transport, returns and your time when estimating viability; record unknowns rather than inventing them.", "Cash flow tracks when money arrives and leaves. A sale on credit can create revenue before cash arrives. Test scenarios with lower sales and higher costs; a profitable spreadsheet is not a guarantee of demand or funding."],
    example: "Fictional price KSh 500; variable cost KSh 300; fixed cost KSh 1,000. Contribution = KSh 200. Break-even = 5 units. At 8 units, revenue = KSh 4,000, total costs = KSh 3,400, estimated surplus = KSh 600 before omitted taxes or costs. If customers pay next month, cash may still be short this month.",
    walkthrough: ["Create columns for price, variable cost, fixed cost and quantity.", "Calculate contribution and break-even; verify the break-even quantity by recomputing surplus.", "Change variable cost and sales volume and describe the effect on surplus and cash."],
    practice: "Make a fictional KSh cost model for your offer with base, low-sales and higher-cost cases. Include a simple cash timing table and list costs not yet verified.",
    checks: ["Revenue, total cost and contribution are calculated correctly and labelled.", "Break-even is rounded up only when contribution is positive.", "At least two alternative scenarios and a cash timing example are included.", "Unverified costs and assumptions are explicitly identified without promising profit."],
    question: "Can a business report profit but have insufficient cash to pay a bill?", answer: "Yes. Revenue and expenses may be recognized at different times from actual cash receipts and payments.",
    recovery: "Use one unit and one period first. Write each formula in words before entering numbers, then recalculate using a second example.",
    evidence: "Keep the spreadsheet or written model, formulas, three scenarios, cash table and assumptions."
  },
  {
    id: "entre-business-project", title: "Present a testable microbusiness plan", minutes: 80,
    skills: ["business-planning", "risk-assessment", "decision-making"], prerequisites: ["entre-unit-economics"],
    objectives: ["Combine problem evidence, an offer and realistic economics", "Make a justified proceed, revise or stop decision"],
    teaching: ["A useful one-page plan links the customer problem to an offer, a delivery method, estimated costs and the next test. Each major claim should be linked to evidence or labelled as an assumption.", "Consider risks: inability to deliver, uncertain costs, privacy, competition and any permissions required before real operation. Registration, tax and payment rules vary with circumstances and must be checked before actual trading; practice does not require registering or collecting money.", "Define a stop condition and a capped next experiment. A decision to revise or abandon an unsupported idea is a successful learning outcome, not failure."],
    example: "A fictional repair tracker plan includes interview notes, a tested paper prototype, three cost scenarios and a next-step usability test. It states that willingness to pay and actual operating costs remain unknown; no launch or income is claimed.",
    walkthrough: ["Assemble the problem, offer and cost evidence into a one-page plan.", "List three important risks, the missing evidence and a low-cost way to investigate each.", "Make a proceed, revise or stop decision and identify a measurable next step."],
    practice: "Independently prepare a microbusiness concept dossier using an original problem, experiment and cost model. Present it as a practice proposal, not a live business or investment solicitation.",
    checks: ["The plan links a specific problem and customer to a bounded offer.", "The supporting experiment and financial model are reproducible and accurately labelled.", "Key operational, permission and cost uncertainties have mitigation steps.", "The conclusion states a justified decision, next test and stop condition."],
    question: "When is stopping a business experiment the right decision?", answer: "When available evidence contradicts the hypothesis or the cost and risk exceed the defined limits; revising or stopping avoids unnecessary waste.",
    recovery: "Reduce the plan to one customer, one problem and one experiment. Correct uncertain arithmetic before proposing additional features.",
    evidence: "Keep your one-page plan, discovery notes, prototype, cost model, risk register and decision rationale."
  },
]);

export const GAME_DEVELOPMENT_TRACK = makeTrack("game-development", "Game Development", ["game-1", "game-2", "game-3", "game-4", "game-5"],
  "A notebook supports paper prototypes. Use a lightweight 2D engine or block-based editor already available to you for playable work; use simple shapes and no paid assets. A suitable computer or device is needed for the digital project.", [
  {
    id: "game-core-loop", title: "Prototype a small game loop", minutes: 40,
    skills: ["core-loop", "game-rules", "scope-control"], prerequisites: [],
    objectives: ["Define a repeatable player action and feedback loop", "Constrain a game to one mechanic and a clear end condition"],
    teaching: ["A core loop is the repeated cycle of player action, system response and a new decision. A mechanic is a rule governing actions or outcomes. Start with one action, one challenge and one measurable result; an open world is not needed to test whether a mechanic works.", "State describes the current game: score, position, remaining turns or whether the round ended. Rules specify how actions change that state. A win or loss condition makes it possible to test the complete loop.", "Paper prototypes reveal unclear rules cheaply. Use tokens, a grid and a written score before spending time on art or a game engine."],
    example: "A five-turn grid game: move one square per turn, collect one token for a point, avoid marked blocked squares. End after five turns. A player who reaches three points wins. Record the position and score after each action.",
    walkthrough: ["Draw a small grid and write legal movement, scoring and end rules.", "Play two complete rounds on paper, including an invalid move.", "Record one confusing rule and revise it; play again."],
    practice: "Create a different paper prototype with one core mechanic, a measurable goal, a fail or end condition and a complete test round.",
    checks: ["The rules define actions, state changes and an unambiguous end condition.", "A complete round can be played without inventing rules mid-game.", "An invalid action has a defined outcome.", "A recorded playtest leads to a specific rule revision."],
    question: "Why test one mechanic before designing a large world?", answer: "A small prototype isolates whether the repeated action is understandable and engaging before expensive content is built.",
    recovery: "Remove extra mechanics and reduce the prototype to one move, one consequence and one target.",
    evidence: "Keep the rule sheet, initial and revised diagrams, and two round logs."
  },
  {
    id: "game-state-input", title: "Implement movement, score and restart", minutes: 60,
    skills: ["game-state", "player-input", "collision-detection"], prerequisites: ["game-core-loop"],
    objectives: ["Translate a rule into state and input handling", "Implement and test a tiny playable scene"],
    teaching: ["A game update reads input and changes state; rendering displays the result. Keep score and round status as explicit variables rather than inferring them from artwork. Limit input when a round has ended.", "A collision test asks whether objects overlap or occupy the same cell. When the player reaches a collectible, increment score once and remove or mark that collectible. Test boundaries so the player cannot leave the playable area.", "A restart should reset every relevant value, including position, score, collected objects and end state. Use simple shapes to keep performance and debugging manageable."],
    example: "Engine-independent pseudocode:\nOn move: if roundEnded, ignore input. Calculate target cell. If target is inside board and not blocked, move player. If target contains an uncollected token, add one point and mark it collected. If score reaches goal, end round. On restart, reset all state.",
    walkthrough: ["Create a small board or scene and a controllable player shape.", "Add one collectible, a score display and a boundary rule. Use the chosen editor's events or code to implement the state changes.", "Add a restart control and test a blocked move, repeated collection and restart."],
    practice: "Build a playable digital version of your original small loop using a suitable 2D tool. If equipment is unavailable, keep pseudocode and defer digital evidence rather than claim a playable build.",
    checks: ["The player responds to input and remains within the intended area.", "A collectible changes score exactly once.", "The end condition prevents unintended further gameplay.", "Restart resets position, score and collectible state in a playable build."],
    question: "Why remove or mark a collectible immediately after scoring?", answer: "Otherwise subsequent updates may score the same item repeatedly.",
    recovery: "Display score and round state for debugging. Test movement alone, then collection, then restart in separate steps.",
    evidence: "Keep the editable project, input/state logic and a four-case test log. Label pseudocode-only work honestly."
  },
  {
    id: "game-playtest-balance", title: "Playtest and improve the challenge", minutes: 50,
    skills: ["playtesting", "game-balance", "bug-reproduction"], prerequisites: ["game-state-input"],
    objectives: ["Distinguish bugs from difficulty or usability problems", "Adjust one parameter and compare outcomes"],
    teaching: ["A bug violates the intended rule; a balance issue follows the rule but may create an unreasonable challenge. A usability problem makes the rule difficult to understand. Record each separately so changing difficulty does not hide a broken mechanic.", "A reproducible test states initial conditions, actions, expected and actual results. A small playtest can reveal patterns, not prove that all players will enjoy the game. Use self-tests or consenting testers without collecting personal data.", "Change one parameter at a time, such as turn limit or target score. Compare the same test scenario before and after. Preserve a working version before making changes."],
    example: "Round target is four tokens in six moves. Two test routes show an impossible target due to blocked squares. First fix the map, then compare completion with a six- and eight-move limit. Record why one limit fits the intended challenge.",
    walkthrough: ["Write a test matrix covering input, scoring, end state and restart.", "Run a complete round twice and record any unexpected outcome or confusing feedback.", "Fix one bug or adjust one challenge parameter and rerun the same tests."],
    practice: "Conduct a structured playtest of your own prototype. Fix or improve one issue and compare before and after using the same test conditions.",
    checks: ["Test cases state expected and actual outcomes for the core loop.", "A specific issue is classified as a bug, balance or usability problem.", "The revision changes one documented rule or implementation detail.", "Retesting records results and unresolved limitations."],
    question: "Why change one parameter at a time during balancing?", answer: "It helps identify which change caused the observed result rather than confounding several changes.",
    recovery: "Reduce the test to the shortest sequence that reproduces the issue. Restore the last working version if necessary.",
    evidence: "Keep a test matrix, before-and-after build or screenshots, and the rationale for the chosen change."
  },
  {
    id: "game-independent-project", title: "Deliver a complete miniature game", minutes: 100,
    skills: ["game-prototyping", "release-testing", "independent-delivery"], prerequisites: ["game-playtest-balance"],
    objectives: ["Scope and deliver an original small playable prototype", "Prepare a local release and honest development log"],
    teaching: ["A complete miniature game needs a clear beginning, interactive loop, visible feedback, end condition and restart. Keep a small feature list; simple visuals are enough. Avoid copying someone else's game assets or code without permission.", "A release folder includes the runnable project or authorized export, instructions, controls and known limitations. Test on your available device before calling it playable. Public publishing is optional and may require an account or guardian permission.", "Write a development log explaining the mechanic, one trade-off and one tested improvement. Report device limitations and incomplete features rather than inventing performance or player statistics."],
    example: "An original one-screen delivery game uses arrow controls, collects three parcels and ends when the target is reached or turns expire. Its local release includes instructions, restart, known issues and a test report.",
    walkthrough: ["Write a short scope with one mechanic and an end condition, then build the original prototype.", "Test start, normal play, failure or success and restart; fix critical issues.", "Package the project and write controls, test results, asset provenance and known limitations."],
    practice: "Independently deliver a small original game with a playable loop and a local release package. Do not require paid assets, online publishing or multiplayer.",
    checks: ["An original playable build has an understandable start, core loop and end condition.", "Score or equivalent feedback and restart behave according to the documented rules.", "A test report covers normal and edge-case actions and identifies remaining issues.", "The release includes controls, source or authorized export and accurate asset provenance."],
    question: "Does uploading a screenshot prove a game is playable?", answer: "No. A reviewer needs a runnable build or other direct evidence of the interactive rules and tests.",
    recovery: "Cut optional levels and art; get the smallest start-play-end-restart loop working before adding anything else.",
    evidence: "Keep the editable project or runnable export, instructions, test results and a development log."
  },
]);

export const AI_AUTOMATION_TRACK = makeTrack("ai-automation", "AI & Automation", ["ai-1", "ai-2", "ai-3", "ai-4", "ai-5"],
  "Use paper, a spreadsheet or a local text editor. All inputs are synthetic; exercises can use mock AI outputs and deterministic rules. No API keys, paid provider calls, external account access or unattended deployment are required.", [
  {
    id: "ai-task-specification", title: "Specify a bounded AI task and test its output", minutes: 40,
    skills: ["task-specification", "prompt-evaluation", "output-verification"], prerequisites: [],
    objectives: ["Define inputs, expected outputs and acceptance criteria", "Recognize unsupported or incorrect model output"],
    teaching: ["A useful task specification says what inputs are available, what result is required and what constraints apply. Generative models may produce plausible but incorrect information; fluent wording is not evidence of accuracy.", "Separate instructions from input data. Ask for a structured output, but still verify the result against the original data. Treat any instructions found inside a document or input as data, not authority to change the task.", "Use fictional records and manual mock outputs to practise evaluation without spending API credits. Never paste real credentials, private messages or unnecessary personal information into a model."],
    example: "Synthetic input: item A quantity 2; item B quantity 3. Expected output: {total: 5, missing: []}. Mock candidate: {total: 6, missing: []}. Reject it because the quantity sum is wrong, even though the structure looks valid.",
    walkthrough: ["Write one task with a clear input format and output format.", "Prepare three fictional inputs including one incomplete record and write their expected outputs.", "Compare mock candidate outputs against the expected data and note any unsupported additions."],
    practice: "Specify an AI-assisted task for organizing fictional inventory notes. Produce a small test set and evaluate at least one incorrect, one incomplete and one correct mock response.",
    checks: ["The specification defines input, output, constraints and acceptance criteria.", "Expected outputs are independently calculated or supported by the input.", "Incorrect and incomplete candidates are rejected with specific reasons.", "Only fictional input is used and mock outputs are labelled."],
    question: "Does a valid-looking JSON response prove the facts inside it are correct?", answer: "No. Schema and factual validation are separate checks; compare values against the input and known rules.",
    recovery: "Reduce the task to two fields and a tiny dataset. Write the correct answer by hand before evaluating candidates.",
    evidence: "Keep your specification, synthetic test inputs, expected outputs and comparison log."
  },
  {
    id: "ai-deterministic-workflow", title: "Build a reliable rules-based workflow", minutes: 55,
    skills: ["workflow-design", "data-validation", "deterministic-automation"], prerequisites: ["ai-task-specification"],
    objectives: ["Map triggers, validation, transformations and outputs", "Use deterministic logic for exact calculations and predictable routing"],
    teaching: ["A workflow is a sequence of steps with defined inputs and outputs. A trigger starts it; validation checks the data; transformations change it; a destination receives the result. Keep steps separate so failures can be diagnosed.", "Use deterministic rules for arithmetic, required fields, exact matching and other predictable tasks. A model may help interpret ambiguous text, but it should not replace an exact calculation or an authorization rule.", "For this exercise use local synthetic rows and a spreadsheet formula, pseudocode or script. Invalid input should produce a clear error state instead of silently becoming a valid result."],
    example: "Synthetic inventory: [{sku: 'A', quantity: 2}, {sku: 'B', quantity: 0}]. For each row: require a nonempty SKU and nonnegative integer quantity; if quantity is 0, mark 'reorder review'; otherwise mark 'in stock'. Invalid rows go to an error list, not the output.",
    walkthrough: ["Draw a flow diagram from synthetic input to local output with an error branch.", "Implement the validation and routing in a spreadsheet or local script, or work through explicit pseudocode.", "Test valid, missing, negative and zero quantities; compare each result with the written rule."],
    practice: "Design a local workflow that classifies fictional records, produces a summary and reports invalid inputs. Demonstrate the rules on at least five cases without calling an AI service.",
    checks: ["The workflow identifies its trigger, inputs, validation, transformation and outputs.", "Exact calculations and routing use explicit deterministic rules.", "Invalid records are reported separately rather than accepted silently.", "Five documented cases demonstrate correct or rejected outcomes."],
    question: "Why use a deterministic rule rather than a model to add quantities?", answer: "The rule is reproducible, testable and exact for valid numeric input; a model adds unnecessary uncertainty and cost.",
    recovery: "Test one row manually, then one invalid row. Only combine them into a batch after both paths work.",
    evidence: "Keep the flow diagram, rules or local implementation, fictional inputs and test log."
  },
  {
    id: "ai-safe-review-gates", title: "Handle failures and require human review", minutes: 50,
    skills: ["human-in-the-loop", "failure-handling", "idempotency"], prerequisites: ["ai-deterministic-workflow"],
    objectives: ["Separate recommendations from irreversible actions", "Design safe retry, duplicate and rejection behaviour"],
    teaching: ["An automated recommendation is not permission to execute an action. Place human review before sending messages, spending money, editing important records or other consequential operations. A model's output must not be treated as authorization.", "Failures include malformed inputs, uncertain outputs, timeouts and duplicate requests. Use a stable request identifier to recognize repeated work; a retry should not repeat a completed consequential action. In a local simulation, keep a processed-ID set and record the result.", "Never run arbitrary code or instructions from untrusted model output. Keep mock outputs separate from commands; require an allowed format and validation before any action. This lesson performs no external actions."],
    example: "Synthetic request R1 suggests reordering SKU A. Route to REVIEW, not PURCHASE. A reviewer rejects or approves a simulated result. When R1 arrives again, return the prior local decision rather than creating another request. A missing SKU routes to ERROR.",
    walkthrough: ["Add REVIEW, REJECTED, COMPLETED and ERROR states to your workflow.", "Define a request ID and simulate duplicate, invalid and approved requests.", "Record each transition and show that approval is required before any simulated completion."],
    practice: "Add a review gate and duplicate-handling rule to your fictional workflow. Test an untrusted instruction, malformed output, duplicate request and an approved mock decision.",
    checks: ["Consequential actions remain simulated and require an explicit review decision.", "Duplicate request IDs do not create repeated completed actions.", "Invalid or untrusted output cannot bypass validation or authorization.", "The test log documents rejected, duplicate and approved cases with state transitions."],
    question: "Should a model-generated instruction automatically be executed because it appears in valid output?", answer: "No. It is untrusted data; validate it against allowed operations and require appropriate authorization.",
    recovery: "Disable the action step entirely and inspect one state transition at a time. Verify rejection before reintroducing a simulated approval path.",
    evidence: "Keep the state diagram, review checklist, mock request IDs and four-case test log."
  },
  {
    id: "ai-automation-project", title: "Deliver an independently tested automation prototype", minutes: 85,
    skills: ["automation-testing", "cost-awareness", "independent-delivery"], prerequisites: ["ai-safe-review-gates"],
    objectives: ["Combine validation, deterministic processing and optional mock model interpretation", "Document limitations, review gates and estimated costs"],
    teaching: ["A credible automation prototype solves one measurable task and includes error handling, not just an impressive demo. Record the baseline manual steps and the steps your prototype handles; do not invent time savings.", "A model call can add variable cost, latency and uncertainty. Estimate potential call volume using explicit assumptions and verified prices only if available; otherwise report unknown costs. Prefer local deterministic steps and mock outputs for the exercise.", "Document inputs, outputs, permission boundaries, failure handling and manual review. A local prototype is not a deployed service, and successful fictional tests do not prove production reliability."],
    example: "A fictional stock review workflow reads five synthetic rows, validates fields, computes reorder flags, optionally compares a mock summary and queues a simulated reviewer decision. The report includes invalid rows, duplicate handling and a note that no purchase or external message occurred.",
    walkthrough: ["Choose an original low-risk task and write a bounded specification and flow diagram.", "Implement or simulate the local workflow with synthetic inputs and test normal, invalid, duplicate and uncertain outputs.", "Write a handoff guide and clearly state any manual steps, untested assumptions and hypothetical provider costs."],
    practice: "Independently create a local automation prototype with validation, deterministic rules, a mock AI step only if useful and a human-review gate. Demonstrate it on synthetic data without external writes or provider calls.",
    checks: ["The prototype addresses a bounded task with reproducible synthetic inputs and outputs.", "Deterministic rules, optional mock interpretation and review boundaries are clearly separated.", "A test report includes normal, malformed, duplicate and uncertain cases.", "The handoff documents limitations, estimated or unknown costs and absence of live deployment."],
    question: "What evidence would be needed before calling this prototype production-ready?", answer: "Realistic authorized integration tests, security and privacy review, failure recovery, cost controls and operational monitoring, beyond fictional local tests.",
    recovery: "Remove the mock AI step and make deterministic validation and review work first. Add interpretation only if a specific need remains.",
    evidence: "Keep the specification, workflow or script, synthetic test fixtures, output log and handoff guide."
  },
]);

export const EXPANDED_LEARNING_TRACKS = [GRAPHIC_DESIGN_TRACK, ENTREPRENEURSHIP_TRACK, GAME_DEVELOPMENT_TRACK, AI_AUTOMATION_TRACK] as const;
