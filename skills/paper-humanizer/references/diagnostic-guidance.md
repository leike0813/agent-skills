# Diagnostic guidance

Read this reference in review and full modes after `SKILL.md` and the selected mode playbook. It supplies detailed probes and intervention guidance. The taxonomy and invariants in `SKILL.md` remain authoritative.

## Contents

1. Evidence and information-unit discipline
2. Content, academic, lexical, organization, rhythm, and voice probes
3. Intervention selection and dependencies
4. Worked examples
5. Final challenge

## Evidence discipline

Treat AI-like style as a cluster-detection problem. Search terms locate candidates; they do not establish findings.

Use three kinds of evidence:

- **Local:** the quoted span visibly performs the named mechanism, such as repeating one proposition in new words.
- **Distributional:** the construction recurs across a bounded region, such as six paragraphs with the same closing move.
- **Contextual:** the construction has no needed genre, disciplinary, structural, or rhetorical function.

Strong findings usually combine local evidence with either repetition or context. An isolated weak cue belongs in unresolved observations or nowhere.

Confidence:

- `high`: mechanism visible, repeated or clustered, and no plausible contextual explanation remains;
- `medium`: mechanism visible but could partly arise from genre, translation, or required structure;
- `low`: cue isolated, coverage partial, or context absent.

Severity:

- `high`: distorts claim strength, hides agency, repeats substantial content, or dominates a section;
- `medium`: repeatedly pads reasoning, flattens movement, or makes relations harder to follow;
- `low`: local and mainly stylistic.

Keep confidence and severity separate.

## Information-unit test

Before recommending deletion, merge, or split, write a compact proposition for each sentence or clause. Mark anything that changes:

- the asserted event or relation;
- the evidence or example;
- population, time, condition, comparison, or exception;
- certainty, negation, limitation, or causal strength;
- the logical link to nearby claims;
- terminology needed for stable reference;
- the paragraph's rhetorical job.

Two sentences are redundant only when these marks are the same and the repetition has no purposeful emphasis, recap, or cohesion function. A shorter rewrite is unsafe when it drops even one marked difference.

Treat direct quotations as fixed text. Preserve their exact wording and punctuation, delimiters, and attribution, and do not introduce wording into or take wording out of a quotation.

## Content probes

### Significance and promotion

Ask:

- Does the passage state importance without evidence or attribution?
- Could the significance clause be removed without changing the factual claim?
- Does an evaluative adjective replace a measurable property?
- Does a trailing participial phrase merely rename the preceding fact as evidence of success, resilience, or importance?

Safe change: state the concrete fact or supported evaluation directly.

Unsafe change: removing an explicit authorial interpretation that the surrounding argument develops, or weakening a sourced significance judgment.

### Attribution and unsupported filling

Ask:

- Can the named source be identified from the text?
- Does `research suggests` summarize cited evidence or hide that no evidence is supplied?
- Does a gap disclaimer turn into guesses about motives, biography, reception, or future behavior?

Never invent a source. A bounded suggestion may be “name the existing source” or “remove the attribution frame if this is the author's claim.”

### Challenges and endings

Compare the ending with the preceding evidence. Generic resilience, bright-future, and ongoing-journey language carries no new unit. A conclusion that synthesizes actual findings, implications, limitations, or next steps remains functional even when it repeats key terms.

### Author stance and sterile neutrality

First identify what the genre permits and what the source already claims. A methods section may appropriately suppress the actor; a discussion or argumentative essay may need the author's stated interpretation to remain visible.

Flag stance erasure only when local or document-level evidence shows that an existing judgment has been converted into anonymous, uniformly cautious prose. The absence of `I` or `we` alone is not evidence. A safe intervention can restore an actor, judgment verb, or evidence-matched assertion already supported by the source or explicit user input. If the needed view, disagreement, limitation, surprise, or reasoning is absent, record the item as unresolved and request author input. Never manufacture it as a humanizing device.

### Academic argument and evidence probes

Use the section's function before treating a missing link as a defect. A method detail can be necessary for reproducibility even when it does no argumentative work, and a related-work fact can be legitimate under a survey convention.

#### Prescription in analytical prose (Pattern 40)

Ask whether a prescriptive phrase replaces a finding or limitation. In analysis or discussion, remove only a prescriptive frame whose meaning is already available in the source. Report an unsupported recommendation and leave it unresolved unless the author explicitly authorizes its removal. Prescription in Future Work or a bounded recommendation subsection can be functional.

Never infer `has not been tested` from `requires further investigation`. If the source does not supply the missing limitation, ask for the author's intended claim or leave it unresolved.

#### Facts without an explicit link (Pattern 41)

For each cited result, ask what it establishes for the current question. A fact is actionable when its contribution is absent and cannot be recovered from nearby source text.

Never invent a purpose, explanation, causal link, or consequence. If the source states the link elsewhere in the same section, reorder or merge existing units so that it follows the fact. Preserve the source's association strength. An observed association does not support a causal rewrite. Keep legitimate survey lists and method details needed for reproducibility.

#### Repeated study introductions (Pattern 42)

Shorten a repeated full introduction only for the same study in nearby related context. Preserve the first full citation, distant references, and later mentions that add a distinct experiment, method, result, or condition. Use a short reference only when its antecedent and cited study remain unambiguous.

#### Template-driven paragraphs (Pattern 43)

Ask what specific question the paragraph answers. Repeated topic-support-summary moves across otherwise unrelated paragraphs are stronger evidence than a paragraph that merely announces its subject. A navigation or transition paragraph may still have a document function.

If an existing argument or link is buried by the current order, reorder, split, or merge units within the same section. Preserve every information unit, claim, qualification, citation, argumentative relation, and authorial stance. Do not delete required methods, ethics, funding, acknowledgments, or reproducibility details.

#### Negative framing in academic argument (Pattern 9)

Remove a denied alternative when no prior claim, competing interpretation, reader assumption, or live contrast establishes it. Keep negations that correct a stated claim or separate similar concepts. Do not change the positive claim or the author's stance to make the prose smoother.

## Lexical and syntactic probes

### Vocabulary clusters

For each watched word, identify its job. `Landscape` may be the exact geographic subject; `significant` may report a statistical test; `foster` may be a quoted policy term. Flag a cluster only when prestige vocabulary substitutes for specific relations or recurs independent of topic.

### Copula avoidance and nominalization

Try a plain predicate mentally:

- `serves as an illustration of` → `shows`;
- `conducted an examination of` → `examined`;
- `the implementation of X resulted in an improvement in Y` → `X improved Y`.

Keep the original when the nominalization names a stable method, construct, legal act, or object of analysis. Restoring an actor is safe only when the source identifies that actor.

### Participial tails

Test whether the `-ing` phrase supplies a supported simultaneous action, means, or consequence. If it only praises or vaguely interprets the main clause, remove it. Do not turn correlation into causation while making the sentence direct.

### Hedging and boosting

List the proposition and its evidence level. Delete stacked duplicates, but retain qualifiers that encode epistemic status. `May` and `is associated with` can carry different causal commitments; do not compress them blindly.

### Chinese and cross-language prose

Read through the modifiers once to find the action. If stacked openings force a second reading, try bringing the actor forward. For example, “在低温条件下，基于对传感器漂移的分析，研究组对采样间隔进行了调整” can become “研究组分析了低温条件下的传感器漂移，据此调整了采样间隔” **only if** the source places the drift under low temperature. If the condition governs the adjustment, keep it with 调整. When scope is ambiguous, keep the original attachment and flag the ambiguity.

“团队计划对每个样本进行三次复测” can become “团队计划将每个样本复测三次”. “团队复测了三个样本” changes both the unit counted and the status of the work. In “样本由甲组采集，结果由乙组解释”, the two agents matter even when the passive construction repeats.

Check whether an opening or conclusion can be removed without losing topic, scope, or relation. Common candidates include `In recent years`, `with the rapid development of`, `在……背景下`, `随着……不断发展`, generic importance claims, abstract-noun chains, and repeated `从而/进而/此外/因此` sequences.

Read the opening and the research question together. What would the reader lose if the opening disappeared? A practical constraint can explain why the question arises even without a date or statistic. Keep that connection. If a ceremonial lead-in repeats the next sentence, start with the first informative background detail or the problem itself, following #38.

Do not flag:

- terminology established in the field;
- conventional thesis language required by an institution;
- structures created by accurate translation of a source concept;
- four-character phrases that are ordinary, precise, or part of the author's voice.

When suggesting a direct Chinese rewrite, retain logical particles that encode actual contrast, cause, concession, or progression.

## Organization probes

### Connector density

Pair the previous ending with the next opening. “召回率在测试集上有所提高” followed by “因此，该模型能泛化到其他场景” makes a claim about transfer. If the source already draws that inference, preserve its strength and flag the gap for the author. If a move creates the inference, reject that order. Deleting 因此 alone may leave the implication intact.

Create a short list of paragraph-initial and sentence-initial connectors. Ask what relation each one adds. A connector is expendable when adjacency already makes the relation obvious or when it announces organization without expressing contrast, cause, sequence, or scope.

Do not remove transitions until paragraphs become a pile of unsupported claims. Logical visibility is part of information preservation.

### Paragraph templates

Read the questions in order. A result, a generic recap, then a limit on that result may read better with the limit immediately after the result. Two studies reporting the same series of measures may need matching structures. Before combining them, check the original comparison for each measure:

- “阈值为 0.6 时，A 的灵敏度高于 B [1]。阈值为 0.8 时，B 的误报率低于 A [2]。” Each citation supports one comparison.
- “阈值为 0.6 时，A 的灵敏度较高，而 B 的误报率较低 [1, 2]。” This loses the second threshold and obscures which source supports which result. Retain the two comparisons separately.

Represent each paragraph by function: topic, definition, evidence, interpretation, limitation, transition, synthesis. Repetition becomes suspicious when unrelated paragraphs share the same movement and closing sentence without a genre requirement.

Intervene at the smallest supported scope. Within one section, reorder, split, or merge existing units when the evidence shows that the current sequence obscures an existing argument or repeats empty moves. Preserve genre, chapter hierarchy, claims, qualifications, citations, argumentative relations, and authorial stance. A cross-section move requires explicit approval, and full mode executes only the approved scope. Do not restructure merely to create variety.

### Lists and headings

Ask whether readers need to scan, compare, follow a procedure, or refer to named items. If yes, preserve the list. Inline-header bullets are weak evidence when the labels form a genuine taxonomy or interface contract.

Headings need not vary for their own sake. Preserve prescribed capitalization and hierarchy.

## Rhythm probes

Sentence length may contribute evidence, but no target range or required mix exists. A mechanically uniform run can be visible without a score. Inspect:

- repeated sentence openings or grammatical subjects;
- identical clause counts;
- repeated transition-plus-claim shapes;
- the same punctuation at the same relative position;
- repeated manufactured closers;
- whether the run is a protocol, list, abstract, definition block, or deliberate cadence.

A supported F37 finding requires both the run and a mechanical local pattern. Use an existing semantic boundary to split or merge propositions that already belong together when that improves their relation. Never add filler to lengthen a sentence or delete information to shorten it.

One short sentence is normal. Several short, abstract declarations that manufacture drama support pattern 31. One em dash is typography; repeated dashes that replace varied clause relations can support pattern 14.

## Voice-preservation probes

Before changing a marked feature, look for evidence that it belongs to the author:

- the same punctuation or opener recurs in purposeful contexts;
- an aside reveals genuine uncertainty or self-correction;
- first-person stance has a defensible role;
- odd detail, dated reference, or mixed feeling resists generic smoothing;
- lexical complexity matches the discipline and surrounding paragraphs;
- repetition maintains a deliberate motif or term.

Use only evidence visible in the source itself when deciding whether a marked feature belongs to the author.

## Selecting an intervention

Choose the smallest safe operation:

| Mechanism | Usually safe | Common risk |
|---|---|---|
| Exact semantic duplicate | Delete or merge the duplicate span | Dropping a qualification hidden in the second version |
| Unsupported significance | Remove evaluative frame | Removing the author's explicit interpretation |
| Vague attribution | Name an existing source or state the claim directly | Inventing attribution or overstating ownership |
| Copula avoidance | Restore `is`, `are`, or `has` | Flattening a predicate with real semantic content |
| Nominalization chain | Restore a precise verb | Losing a technical construct |
| Generic connector | Delete or replace with the actual relation | Making argument order unclear |
| Paragraph template | Remove an empty recap or regroup existing material | Changing a dependency, scope, attribution, or section without approval |
| Uniform rhythm | Split or merge at a semantic boundary | Altering emphasis, stance, or qualifications |
| Ritual Chinese framing | Begin with the concrete scope or claim | Removing required institutional phrasing |
| Erased author stance | Restore a source-backed actor or evidence-matched judgment | Inventing an opinion, disagreement, or limitation |

Plan paragraph changes before editing local wording. After an approved move, check both joins for broken references or transitions. Then address supported wording and rhythm findings and compare the result with the source.

Suggestions in review mode should name the operation and preservation constraint. Finished replacement wording is optional and should be short enough to demonstrate feasibility, not an unapproved rewrite of the document.

## Worked examples

### Repetition with a hidden qualification

> The intervention reduced response time in the treatment group. Participants who completed all six sessions responded faster, although the difference was not observed among early dropouts.

The second sentence is not a duplicate. It narrows the population and adds an exception. Deleting it would violate information preservation.

### Inflated tail

> The archive contains 1,842 letters, underscoring its crucial role as an enduring testament to local memory.

The count is concrete; the rest stacks unsupported significance. A safe suggestion is to retain the count and delete the evaluative tail, unless the document later argues for that cultural role. Safe rewrite when no such argument follows: “The archive contains 1,842 letters.”

### Functional passive voice

> Samples were heated to 80 °C for ten minutes and then stored at 4 °C.

The procedure, not the operator, is the focus. The passive is conventional and precise here. Do not flag it without another mechanism.

### Statistical run with a genre explanation

> Add 2 mL buffer. Mix for 30 seconds. Incubate for five minutes. Record the absorbance.

Similar sentence lengths arise from imperative protocol steps. The run is not an F37 finding.

### Academic introductions in two languages

Suppose the supplied material states that offshore turbine inspections depend on access by vessel and the paper studies how to identify tower cracks between visits. Two possible openings keep both facts:

> 海上风电机组的现场巡检受船舶通行条件限制。本文研究如何在两次巡检之间识别塔筒裂纹。

> We study how to identify tower cracks between offshore turbine inspections, which depend on vessel access.

Keep a broader English opening when it defines the study population or the venue requires it. A Chinese methods paper may also open directly with a well-defined problem. Preserve the author's voice and follow the brief.

### Empty framing

> 随着数字技术的不断发展，数字平台在社会生活中发挥着越来越重要的作用。

If the next sentence gives the same background more concretely, compress the repetition. Preserve any distinct claim about the period or the role of platforms. Do not substitute an invented policy or growth figure.

### No one takes the denied position

> This is not merely a minor drift. The measured displacement exceeded the design limit.

When nobody in the discussion claims the drift is minor, the denied strawman adds nothing and can go. Keep a real objection, a disputed hypothesis, or a negative finding even when its wording resembles a stock contrast.

### Empty lesson after evidence

> The towers cooled at 1.1 °C per hour. This illustrates the importance of thermal stability.

The first sentence supplies evidence. The second states a generic moral without tying the cooling rate to any claim in the paper. Remove it only when the surrounding text supplies no supported interpretation, and do not replace it with another moral.

### Association at its evidential strength

> Wind speed was associated with modal frequency in the observed data.

Retain the association wording. Even when the paper discusses a possible mechanism elsewhere, this sentence reports an association.

### Document description and reproducibility

> This section describes the sampling procedure.

That sentence only announces document structure. Remove it when navigation is unnecessary, while retaining it where a long document needs an overview. The procedural detail below can be necessary for reproduction even though it has no argumentative function.

> Samples were held at 55% relative humidity for 24 h before imaging.

Keep the detail. It may be reordered within the methods section, but it must survive any informative change.

## Final challenge before reporting

For every retained finding, answer:

1. What exact mechanism is visible?
2. What contextual alternative did I rule out?
3. What information must survive the suggested operation?
4. Could the same root cause cover another affected span?
5. Would a careful human editor plausibly leave this unchanged?
6. If the finding concerns voice, what source or user evidence authorizes the proposed stance?
7. Does the operation stay within the approved section and approved scope?

If the fifth answer is yes because of genre, voice, or uncertainty, lower confidence or move the item to unresolved observations.
