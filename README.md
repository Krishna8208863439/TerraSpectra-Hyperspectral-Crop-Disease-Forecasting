TerraSpectra: Website & Experience Redesign Plan
A plan for a clean, modern, easy-to-use site with a separate home for all the theory, and a working ML tool that anyone can use in under a minute · Prepared December 7, 2026
1. Goal and how we will know it worked
The goal has three parts:
• Clean: a landing page that explains the idea in about a minute, with no wall of theory.
• Easy: a working analyzer where a first-time visitor gets a real result without reading anything.
• Credible and unique: a site that proves its honesty instead of claiming it.
Targets (placeholders to confirm with real users):
• Time from landing to first result: under 60 seconds using the sample data.
• Usability: 5 to 8 test users complete the main task unaided; System Usability Scale score above 75.
• Comprehension: most test users can explain, in their own words, what the confidence card on a result means.
• Core Web Vitals in the "good" range: LCP 2.5 s or less, INP 200 ms or less, CLS 0.1 or less.
• Accessibility: WCAG 2.2 AA, including 4.5:1 contrast for body text.
2. The unique idea: a tool that proves its honesty
Most spectral-AI sites say "accurate" and "AI-powered". TerraSpectra's real strength is different: the project refuses to let a model see a validation plant during training, and it can show the cost of getting that wrong (a naive split inflates Macro-F1 by +0.0881, from 0.4877 to 0.5758).
The whole experience should be built on that. Four pillars:
• Show, don't claim. The Leakage Lab lets a visitor flip one switch and watch an impressive score collapse to the honest one.
• Every result carries its own trust card. Not just "Stressed, 81%", but how sure the model is, whether this plant looks like anything it was trained on, and which wavelengths drove the call.
• Audit your own data. A free tool where a lab uploads a spectral file and gets back what its accuracy looks like under plant-grouped validation. This is the productized version of the audit service and the best lead magnet.
• Honest limits, up front. A visible badge such as "Trained on drought stress in controlled conditions, 79 plants, 2 genotypes". Research buyers trust this.
No competitor research was done for this plan, so "unique" is a hypothesis to test in customer interviews.
3. What the current page tells us
From the homepage screenshot (hero and top of the simulator only):
• Good: strong dark simulator panel, clear primary button, a Leakage Check item in the navigation.
• The navigation mixes the product (Crop Analyzer, Open Workbench) with theory (How It Works, Plans). Visitors face three overlapping calls to action.
• Several claims go beyond what is validated (see the landing page review doc): early detection days before wilting, guaranteed zero leakage, drone and satellite input, 10-day forecasts, irrigation timing.
• The simulator should be labeled as illustrative, not model output.
• Gray secondary text is light on white and needs a contrast check.
The rest of the page was not seen, so this plan should be checked against the full site.
4. Structure: three surfaces, one design system
Split the site so each part does one job.
• Home (marketing): the short landing page. One message, one demo, one primary action.
• Learn (theory): all the explanations, in short articles with interactive diagrams. Linked from the home page, never crammed into it.
• App (workbench): the analyzer, kept simple and focused, living at its own address so the tool never competes with the text.
Top navigation (five items at most): Product, Try it, Learn, Validation, Pricing. One primary button: "Try the analyzer". The Leakage Lab sits under Validation.
5. Landing page blueprint
Each section earns its place. Target: about five screens of scrolling on a phone.
1.  Hero. One headline, one sentence of support, one primary button (Try with a sample plant) and one quiet secondary link (Upload your CSV). Beside it, a small live demo that runs the real model on a sample plant. Suggested headline direction: "Plant stress analytics you can trust." Final wording to be tested.
2.  Proof strip. One striking fact: "A naive validation split inflates accuracy by 9 F1 points. We never use one." Link to the Leakage Lab.
3.  Three-step how it works. Add spectra, get a verdict with a trust card, see the forecast. Three icons, three short lines.
4.  Leakage Lab teaser. A compact interactive: one toggle, two scores, a bar that drops. Full version on its own page.
5.  What you get. Four cards: verdict with confidence, why-overlay on the spectrum, forecast with a range, shareable report.
6.  Who it is for. Short and honest: breeding and phenotyping teams first.
7.  Limits and validation. The honest-limits badge plus a link to the model card.
8.  FAQ. Five questions, collapsible.
9.  Closing call to action. Same primary button, plus a pilot request link.
Copy rules: plain words, no unexplained jargon, claims only as strong as the evidence. Replace Savitzky-Golay, NIR and red-edge with short tooltips on first use.
6. The Learn hub (all the theory lives here)
Keep the landing page clean by moving explanation into short articles, each readable in about five minutes and each with one interactive visual.
• Start here: what spectral crop-stress analysis is, in one page.
• How leaves reflect light: a draggable stress slider on the spectrum (this is where the current simulator belongs).
• Vegetation indices: NDVI, NDRE, PRI, MCARI and red-edge position, each with a small what-it-measures diagram.
• Why validation matters: the leakage story, linking to the Lab.
• How the forecast works: sliding windows and the baselines it must beat.
• How to read a result: the trust card explained piece by piece.
• Methodology and model card: training data, metrics with intervals, limitations, version.
• Glossary: every term, linked from tooltips everywhere.
Content design: write the plain version first, put the technical detail under an "Expert detail" expander, and offer a global Simple / Expert switch. Write articles in MDX so text and interactive components live together and are easy to edit.
7. The workbench: easy by design
The tool must work for someone who has never used it. Build it as a three-step flow, with advanced options hidden.
Step 1: Add data.
• Three equal choices: Try a sample plant, Paste a spectrum, Upload CSV.
• Drag and drop. The app detects columns, wavelengths and the plant identifier, and shows a preview with its guesses. The user confirms or fixes the band mapping.
• A downloadable template and sample file.
Step 2: Check.
• A plain data-quality report: missing values, out-of-range reflectance, unusual wavelengths.
• Each problem has a one-click fix or a clear "here is how to fix it" message. No raw error codes.
Step 3: Results.
• Verdict card with the label, probability and a three-level traffic light (confident, uncertain, outside what the model knows).
• Why-overlay: the user's spectrum with the influential wavelength bands highlighted and one sentence of explanation.
• Forecast chart in calendar days with a range band.
• Time-travel slider to scrub through scan dates and see how the risk evolved.
• Export: PDF report or CSV, with a plain-language summary on top.
Easy-to-use rules: smart defaults, one primary action per screen, undo, keyboard navigation, helpful empty states, saved progress, and a Simple / Expert switch that reveals model settings only when asked.
Mobile: stacked cards, large touch targets, charts that support tap to probe and pinch to zoom, and a results screen that reads top to bottom without horizontal scrolling.
8. Signature features (what makes it memorable)
• Leakage Lab. Use real per-fold results from the project. Toggle between naive and plant-grouped splits and watch the score move from 0.5758 to 0.4877. Show why with a simple picture: replicate scans of the same plant landing on both sides of the split. First version uses precomputed real results; a live recompute can come later.
• Trust card on every result. Three parts: calibrated confidence, an out-of-distribution check (does this spectrum resemble the training data?), and the top wavelength bands behind the call.
• Audit your own data. Upload a spectral file with a plant column and an accuracy figure you were told. The tool re-evaluates with plant-grouped folds and reports the gap, plus a downloadable Validation Passport listing which leakage checks passed.
• Why-overlay. Explanations drawn directly on the spectrum, not in a separate chart.
• Compare with your expert. Let the user mark their own call on a plant and see where the model agrees or differs.
• Private by design. For the lightweight models, run inference in the browser so spectra never leave the user's computer. Say so in the interface; it removes a big adoption barrier for research data.
Pick two or three of these for launch. The Leakage Lab, trust card and audit tool carry the story.
9. Visual and interaction design
• Look: calm, scientific and modern. Lots of white space, one green accent, a dark panel reserved for charts and the simulator.
• Design tokens first: a small, consistent system for color, type, spacing (8-point grid), radius and shadow, defined once and used everywhere.
• Typography: one clean variable sans-serif for text and a monospaced face for numbers and wavelengths. Self-host fonts for speed and privacy.
• Color: keep the green identity but raise contrast to AA. Never rely on red versus green alone; choose a colorblind-safe palette for charts and add icons or labels.
• Themes: light and dark, following the system setting.
• Motion: purposeful and restrained. Animate the things that teach (a score dropping, a slider moving), not decoration. Respect the reduced-motion setting.
• Feedback: skeleton loaders, instant button states, and short plain error messages.
• Components: build on accessible primitives so keyboard and screen-reader support come built in.
10. Which models and techniques to use
The data is small (79 plants, about 2,272 scans, 10 bands). That should drive every choice: favor simple, well-regularized, well-calibrated models over big neural networks, and decide by plant-grouped cross-validation with confidence intervals, never by a single score.
Classification (stress detection)
• Keep the strong baselines already in the project: regularized logistic regression or PLS-DA, Random Forest and XGBoost on vegetation indices plus preprocessed bands.
• Reformulate the target before changing models: label by days since stress onset, and consider an ordinal or severity score instead of a hard binary label. Poor labels, not weak models, are the likeliest cause of the near-chance Macro-F1.
• Benchmark one modern small-data tabular model (for example TabPFN) as a candidate, under the same grouped folds.
• Treat the planned 1D-CNN and GRU/LSTM as experiments, not defaults. Ship them only if they beat the simpler models outside the confidence interval across several seeds.
Forecasting (NDVI)
• Keep the Lag-Feature Random Forest, and add stronger baselines it must beat: Persistence, a linear-trend extrapolation, and a simple local-level or exponential-smoothing model.
• Add a mixed-effects or per-plant-offset benchmark, since each plant has repeated measures.
• Forecast in calendar days, not scan dates, and test by gap length.
Honest uncertainty (the trust card engine)
• Calibration: use Venn-Abers or Platt-style calibration fitted with plant-grouped folds. Isotonic regression can overfit with so little data.
• Prediction sets and intervals: conformal prediction, calibrated at the plant level. For forecasts, use conformalized quantile regression with a quantile forest or gradient-boosting model. Monitor real coverage over time, since temporal data can break the exchangeability assumption.
• Out-of-distribution check: distance to the training data in a PCA or Mahalanobis space, plus hard checks on wavelength range and reflectance bounds.
Explainability
• Use SHAP for the tree models, with a stability check across folds so explanations are not over-claimed.
• For in-browser use, compute a simple band-masking sensitivity score and label it "sensitivity", not SHAP.
Sensor flexibility
• Resample to a canonical wavelength grid, lean on indices that transfer between sensors, and train with random band shifts and sensor-response simulation. Test on the 61-band synthetic data and on any new sensor before claiming support.
Specific libraries and versions change quickly. Confirm current options and licenses in a short spike before committing.
11. Technology stack
• Site and app: Next.js with TypeScript and Tailwind, using accessible component primitives. Static rendering for Home and Learn for speed.
• Learn content: MDX with embedded interactive components.
• Charts: a canvas-based charting library for large spectra with hover probing and annotations (Apache ECharts or Plotly are the leading candidates; pick after a one-day spike on mobile performance). Custom SVG for the Leakage Lab animation.
• Motion: a small animation library, used sparingly.
• In-browser inference: export the lightweight models to ONNX and run them with ONNX Runtime Web. Add golden tests that prove the browser output matches the Python output.
• Server: the FastAPI service from the productization plan for batch scoring, reports, heavier models and saved projects.
• Hosting: a static host or CDN for Home and Learn, the model API on its own service.
• Analytics: privacy-friendly, with events for sample tried, upload started, result viewed, report exported and Lab used.
12. Quality, privacy and safety
• Accessibility: WCAG 2.2 AA, full keyboard use, screen-reader labels, text alternatives for charts (a data table or summary sentence), and visible focus states.
• Performance: lazy-load heavy charts and models, compress and self-host fonts, set performance budgets in CI.
• Privacy: clear data statement, consent on upload, retention controls, and browser-only processing wherever the model allows.
• Security: upload validation, rate limits, per-customer isolation before any saved projects ship.
• Honesty guardrails: every demo that uses synthetic data says so; every metric links to the model card; no claim on the site without a matching test or source.
13. Testing and measurement
• Model correctness: the existing leakage, label-shuffle, calibration and forecast tests, plus browser-versus-Python parity tests for the in-browser models.
• Usability testing: 5 to 8 people from the target group (lab staff, breeders, a few non-experts) doing the main task while thinking aloud. Run once before launch and again after changes.
• Comprehension check: can people say what the trust card and the Leakage Lab mean?
• End-to-end tests: upload, check, result, export on desktop and mobile browsers.
• Automated audits: accessibility and performance checks on every release.
• Product metrics: sample-to-result rate, upload completion, Leakage Lab engagement, report exports, pilot requests, and where visitors drop off.
14. Phased roadmap (about 8 weeks)
This is larger than the website MVP in the 16-week productization plan, so it needs to be merged with that plan and the team size confirmed.
1.  Week 1: Discover. Review the full current site, audit and rewrite claims, choose the primary audience, define the information architecture, run a quick chart-library spike.
2.  Weeks 1–2: Design system. Tokens, typography, color, core components, light and dark themes; low-fidelity then high-fidelity mockups for Home, Learn and the three workbench steps.
3.  Weeks 2–4: Home and Learn. Build the landing page, the Learn hub shell and the first four articles, glossary and tooltips.
4.  Weeks 3–6: Workbench. Three-step flow, data checker, verdict card with trust card, why-overlay, forecast chart, export; in-browser inference for the lightweight models.
5.  Weeks 5–7: Signature features. Leakage Lab and the audit-your-data tool with its Validation Passport.
6.  Weeks 7–8: Harden and test. Usability sessions, accessibility and performance fixes, mobile polish, security review, then launch to a small group.
7.  After launch: read the metrics, fix the top three drop-off points, add the remaining Learn articles and optional features.
15. Risks and how to handle them
• Scope creep: the signature-feature list is long. Ship two or three first and cut the rest.
• Overpromising copy: keep every claim tied to a test or a source.
• In-browser model drift: the exported model could differ from the Python one. Golden parity tests are mandatory.
• Heavy charts on phones: run the performance spike in week 1 and set budgets.
• Too much theory leaking back in: the Learn hub exists to absorb it. Enforce a word budget for the landing page.
• Near-chance classifier: if the week-2 decision gate in the productization plan favors forecasting and audit, the site should lead with those and show the classifier as experimental.
• Team capacity: unknown. Confirm it, then cut features, not quality checks.
16. Decisions needed and assumptions
• Primary audience: labs and breeders first, or growers? This changes the headline and the examples.
• Which signature features ship at launch: the recommendation is Leakage Lab, trust card and audit tool.
• Chart library: decide after the spike.
• Team size and budget: not known; the timeline is a rough estimate.
• All metrics come from the project README and have not been re-run. Targets for usability and speed are placeholders.
• Only the top of the current page was reviewed.
