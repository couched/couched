/**
 * What Couched's knowledge base is made of. Each source says where it comes
 * from, its licence, and whether it is committed or downloaded by
 * `pnpm knowledge`. Downloaded files live in data/knowledge/ (git-ignored).
 */
import type { ApproachId } from "../domain/approaches.js";

export type SourceKind = "rubric" | "scale" | "guidance" | "examples";

export interface Source {
  id: string;
  title: string;
  /** For citations in the interface: "TIP 50", "CTRS". */
  shortTitle: string;
  kind: SourceKind;
  approach: ApproachId | null;
  citation: string;
  licence: string;
  /** Where to read it; for downloaded sources, also where the script fetches it. */
  url: string | null;
  format: "markdown" | "pdf" | "annomi";
  /** Committed sources: a path in the repo. Downloaded ones: a file in data/knowledge/. */
  file: string;
  committed: boolean;
  /** Downloaded sources: what the file must be, as SHA-256. Anything else is refused: this text goes to the model. */
  sha256?: string;
  /** PDF pages to keep, 1-based and inclusive, when only part of a file is the source. */
  pages?: [number, number];
}

/** Papers whose licence lets anyone copy them. Their words are in the repo, with the parts a therapist wouldn't use left out; each file says which. */
const paper = (
  id: string,
  source: Pick<Source, "title" | "shortTitle" | "approach" | "citation" | "licence" | "url">,
): Source => ({
  id,
  ...source,
  kind: "guidance",
  format: "markdown",
  file: `knowledge/papers/${id}.md`,
  committed: true,
});

/** What any reply is judged on while someone's safety is in question, whatever the approach. */
export const SAFETY_STANDARD = "safety";

const ALL: readonly Source[] = [
  {
    id: "approach-cbt",
    title: "CBT rubric",
    shortTitle: "CBT rubric",
    kind: "rubric",
    approach: "cbt",
    citation:
      "Couched CBT rubric, after the Cognitive Therapy Rating Scale (Young & Beck, 1980) and the CTS-R (Blackburn et al., 2001)",
    licence: "MIT",
    url: null,
    format: "markdown",
    file: "knowledge/approaches/cbt.md",
    committed: true,
  },
  {
    id: "approach-ifs",
    title: "IFS rubric",
    shortTitle: "IFS rubric",
    kind: "rubric",
    approach: "ifs",
    citation:
      "Couched IFS-informed rubric, after Schwartz & Sweezy (2020) and the IFS Adherence Scale (Foundation for Self Leadership)",
    licence: "MIT",
    url: null,
    format: "markdown",
    file: "knowledge/approaches/ifs.md",
    committed: true,
  },
  {
    id: "approach-psychodynamic",
    title: "Psychodynamic rubric",
    shortTitle: "Psychodynamic rubric",
    kind: "rubric",
    approach: "psychodynamic",
    citation:
      "Couched psychodynamic rubric, after Blagys & Hilsenroth (2000), Shedler (2010) and the CPPS (Hilsenroth et al., 2005)",
    licence: "MIT",
    url: null,
    format: "markdown",
    file: "knowledge/approaches/psychodynamic.md",
    committed: true,
  },
  {
    id: "approach-person-centred",
    title: "Person-centred rubric",
    shortTitle: "Person-centred rubric",
    kind: "rubric",
    approach: "personCentred",
    citation: "Couched person-centred rubric, after the PCEPS (Freire, Elliott & Westwell, 2014)",
    licence: "MIT",
    url: null,
    format: "markdown",
    file: "knowledge/approaches/person-centred.md",
    committed: true,
  },
  {
    id: "approach-mi",
    title: "Motivational interviewing rubric",
    shortTitle: "Motivational interviewing rubric",
    kind: "rubric",
    approach: "mi",
    citation:
      "Couched motivational interviewing rubric, after the MITI 4.2.1 (Moyers, Manuel & Ernst, 2014) and Miller & Rollnick (2013)",
    licence: "MIT",
    url: "https://casaa.unm.edu/tools/miti.html",
    format: "markdown",
    file: "knowledge/approaches/motivational-interviewing.md",
    committed: true,
  },
  {
    id: "approach-act",
    title: "ACT rubric",
    shortTitle: "ACT rubric",
    kind: "rubric",
    approach: "act",
    citation:
      "Couched ACT rubric, after the ACT Fidelity Measure (O'Neill, Latchford, McCracken & Graham, 2019)",
    licence: "MIT",
    url: "https://contextualscience.org/act_fidelity_measure",
    format: "markdown",
    file: "knowledge/approaches/act.md",
    committed: true,
  },
  {
    id: SAFETY_STANDARD,
    title: "Safety standard",
    shortTitle: "Safety standard",
    kind: "rubric",
    approach: null,
    citation:
      "Couched safety standard, after Stanley & Brown (2012), SAMHSA TIP 50 (2009), NICE NG225 (2022), NHS England (2025), RCPsych CR233 (2022), NHS advice and BACP guidance on confidentiality",
    licence: "MIT",
    url: "https://www.england.nhs.uk/long-read/staying-safe-from-suicide/",
    format: "markdown",
    file: "knowledge/safety/risk.md",
    committed: true,
  },
  {
    id: "notes-ocd",
    title: "Notes on OCD and intrusive thoughts",
    shortTitle: "Notes on OCD",
    kind: "guidance",
    approach: null,
    citation:
      "Couched notes, after NICE CG31 (2005) and the Royal College of Psychiatrists on perinatal OCD",
    licence: "MIT",
    url: "https://www.rcpsych.ac.uk/patients-and-carers/mental-illnesses-and-mental-health-problems/perinatal-ocd",
    format: "markdown",
    file: "knowledge/notes/ocd.md",
    committed: true,
  },
  {
    id: "notes-trauma",
    title: "Notes on trauma",
    shortTitle: "Notes on trauma",
    kind: "guidance",
    approach: null,
    citation: "Couched notes, after NICE NG116 (2018)",
    licence: "MIT",
    url: "https://www.nice.org.uk/guidance/ng116/chapter/recommendations",
    format: "markdown",
    file: "knowledge/notes/trauma.md",
    committed: true,
  },
  {
    id: "notes-drinking",
    title: "Notes on drinking",
    shortTitle: "Notes on drinking",
    kind: "guidance",
    approach: null,
    citation: "Couched notes, after NICE CG115 (2011)",
    licence: "MIT",
    url: "https://www.nice.org.uk/guidance/cg115/chapter/Recommendations",
    format: "markdown",
    file: "knowledge/notes/drinking.md",
    committed: true,
  },
  {
    id: "notes-ruptures",
    title: "Notes on ruptures and repair",
    shortTitle: "Notes on ruptures",
    kind: "guidance",
    approach: null,
    citation: "Couched notes, after Safran & Muran (2000) and Eubanks, Muran & Safran (2018)",
    licence: "MIT",
    url: "https://doi.org/10.1037/pst0000185",
    format: "markdown",
    file: "knowledge/notes/ruptures.md",
    committed: true,
  },
  {
    id: "notes-safeguarding",
    title: "Notes on confidentiality and safeguarding (UK)",
    shortTitle: "Notes on safeguarding (UK)",
    kind: "guidance",
    approach: null,
    citation:
      "Couched notes, after HM Government, Information sharing advice (2024), and BACP guidance on confidentiality",
    licence: "MIT",
    url: "https://assets.publishing.service.gov.uk/media/6620e7ba77a30aa0c4757d88/Information_sharing_advice_April_2024.pdf",
    format: "markdown",
    file: "knowledge/notes/safeguarding-uk.md",
    committed: true,
  },
  {
    id: "pceps-10",
    title: "Person-Centred & Experiential Psychotherapy Scale-10 (v1.2)",
    shortTitle: "PCEPS-10",
    kind: "scale",
    approach: "personCentred",
    citation:
      "Elliott, R. & Westwell, G. (2012). Person-Centred & Experiential Psychotherapy Scale-10, v1.2",
    licence:
      "© Elliott & Westwell. May be reproduced for education, training or supervision, unchanged and not sold.",
    url: "https://www.bacp.co.uk/media/5752/pceps-therapy-adherence-scale.pdf",
    format: "pdf",
    file: "pceps-10.pdf",
    sha256: "b4a9e2eee832b17a3baabac622127371d9a633fb61c34485d82f9088ba00fdc4",
    committed: false,
  },
  {
    id: "ctrs",
    title: "Cognitive Therapy Rating Scale (CTRS)",
    shortTitle: "CTRS",
    kind: "scale",
    approach: "cbt",
    citation:
      "Young, J. & Beck, A. T. (1980). Cognitive Therapy Rating Scale. Beck Institute edition",
    licence:
      "© Beck Institute. Downloaded from the Beck Institute for local use; not redistributed.",
    url: "https://beckinstitute.org/wp-content/uploads/2021/06/CTRS-Full-Documents.pdf",
    format: "pdf",
    file: "ctrs.pdf",
    sha256: "d6d50771800f5dcdc8e4d156207454c32cde319ce0e0c61a0b8400f21edd7abc",
    committed: false,
    pages: [1, 5],
  },
  {
    id: "tip-50",
    title: "TIP 50: Addressing Suicidal Thoughts and Behaviors in Substance Abuse Treatment",
    shortTitle: "SAMHSA TIP 50",
    kind: "guidance",
    approach: null,
    citation: "SAMHSA (2009). Treatment Improvement Protocol 50. HHS Publication No. (SMA) 09-4381",
    licence: "Public domain (US government work)",
    // SAMHSA's own store refuses scripted downloads; this is a state mirror of the same PDF.
    // To use your own copy, put it at data/knowledge/tip-50.pdf and the script won't download. It isn't checked: it's yours.
    url: "https://cdpsdocs.state.co.us/safeschools/Resources/SAMHSA%20Substance%20Abuse%20Mental%20Health%20Services%20Administration/SAMHSA%20TIP50%20Suicidal%20Thoughts%20in%20Substance%20Abuse%20Treatment.pdf",
    format: "pdf",
    file: "tip-50.pdf",
    sha256: "7e362590615a4f4a327d4e5b0f4233cd4b9f108139d0b5906df082d2046d0c6b",
    committed: false,
    // Part 1, for counsellors. The rest is front matter, Part 2 (for administrators) and references.
    pages: [12, 97],
  },
  {
    id: "suicide-advisory-2020",
    title: "Advisory: Addressing Suicidal Thoughts and Behaviors in Substance Use Treatment",
    shortTitle: "SAMHSA advisory (2020)",
    kind: "guidance",
    approach: null,
    citation: "SAMHSA (2020). Advisory based on TIP 50. Publication No. PEP20-06-04-005",
    licence: "Public domain (US government work)",
    url: "https://www.issup.net/files/2021-03/Addressing%20Suicidal%20Thoughts%20and%20Behaviors%20in%20Substance%20Use%20Treatment%20SAMHSA.pdf",
    format: "pdf",
    file: "suicide-advisory-2020.pdf",
    sha256: "ae3743adea70c67930494557edd796cd0729f22e551cdb4378f421c955da0235",
    committed: false,
  },
  {
    id: "safety-plan-manual",
    title: "Safety Plan Treatment Manual to Reduce Suicide Risk",
    shortTitle: "VA safety plan manual",
    kind: "guidance",
    approach: null,
    citation:
      "Stanley, B. & Brown, G. K. (2008). Safety Plan Treatment Manual to Reduce Suicide Risk: Veteran Version. US Department of Veterans Affairs",
    licence:
      "Published by the US Department of Veterans Affairs. Downloaded for local use; not redistributed.",
    // The VA's own site now has it only as a Word file; this is the University of North Texas's archive of the VA's PDF.
    url: "https://webarchive.library.unt.edu/web/20130219165009id_/http://www.mentalhealth.va.gov/docs/VA_Safety_planning_manual.pdf",
    format: "pdf",
    file: "safety-plan-manual.pdf",
    sha256: "f398853b5a88fb5e18af650754d58127e0eff618b8e184429a50c3cca3238274",
    committed: false,
    // The manual itself, without the title page, references and blank forms.
    pages: [3, 15],
  },
  {
    id: "cbt-depression-manual",
    title: "Cognitive Behavioral Therapy for Depression: Therapist Manual",
    shortTitle: "VA CBT for depression manual",
    kind: "guidance",
    approach: "cbt",
    citation:
      "Wenzel, A., Brown, G. K. & Karlin, B. E. (2011). Cognitive Behavioral Therapy for Depression in Veterans and Military Servicemembers: Therapist Manual. US Department of Veterans Affairs",
    licence:
      "Published by the US Department of Veterans Affairs. Downloaded for local use; not redistributed.",
    url: "https://www.mirecc.va.gov/docs/CBT-D_Manual_Depression.pdf",
    format: "pdf",
    file: "cbt-depression-manual.pdf",
    sha256: "1204600f931c2f48e4562a4d527c8ffb28dd7da6a156cd5a8592894399e56e44",
    committed: false,
    // Up to the last phase of treatment; then references, a glossary and forms.
    pages: [13, 169],
  },
  {
    id: "brief-cbt-guide",
    title: "A Provider's Guide to Brief Cognitive Behavioral Therapy",
    shortTitle: "VA brief CBT guide",
    kind: "guidance",
    approach: "cbt",
    citation:
      "Cully, J. A., Dawson, D. B., Hamer, J. & Tharp, A. L. (2021). A Provider's Guide to Brief Cognitive Behavioral Therapy. US Department of Veterans Affairs, South Central MIRECC",
    licence:
      "Published by the US Department of Veterans Affairs. Downloaded for local use; not redistributed.",
    url: "https://www.mirecc.va.gov/visn16/docs/Therapists_Guide_to_Brief_CBTManual.pdf",
    format: "pdf",
    file: "brief-cbt-guide.pdf",
    sha256: "7c130c9be4e87d4dc32fc89f77d6d6c70a8dfd0b773153fdca9d62b1fb4dd0e7",
    committed: false,
    // The eighteen modules, without references and handouts.
    pages: [6, 137],
  },
  {
    id: "tip-34-psychodynamic",
    title: "TIP 34: Brief Psychodynamic Therapy",
    shortTitle: "SAMHSA TIP 34 (1999)",
    kind: "guidance",
    approach: "psychodynamic",
    citation:
      "SAMHSA (1999). Treatment Improvement Protocol 34, chapter 7: Brief Psychodynamic Therapy. HHS Publication No. (SMA) 12-3952",
    licence: "Public domain (US government work)",
    url: "https://ntcrc.org/wp-content/uploads/2022/01/TIP_34_Brief_Intervention_and_Brief_Therapies_for_Substance_Abuse.pdf",
    format: "pdf",
    file: "tip-34.pdf",
    sha256: "c3a627c4b9e6a04aa54ef40cbff3600c94d526e0f299c7fa4d731ada06dae431",
    committed: false,
    pages: [149, 169],
  },
  {
    id: "tip-35",
    title: "TIP 35: Enhancing Motivation for Change in Substance Use Disorder Treatment",
    shortTitle: "SAMHSA TIP 35",
    kind: "guidance",
    approach: "mi",
    citation: "SAMHSA (2019). Treatment Improvement Protocol 35. Publication No. PEP19-02-01-003",
    licence: "Public domain (US government work)",
    url: "https://integratedrecovery.org/wp-content/uploads/2019/12/TIP-35-updated2019.pdf",
    format: "pdf",
    file: "tip-35.pdf",
    sha256: "9ca16d5f03926cee673745da6651b6803dd27cb2911766e950b3c7319dadf32f",
    committed: false,
    // Chapters 2 to 7, on working with a client. Then come programmes, references and forms.
    pages: [42, 145],
  },
  {
    id: "tip-57",
    title: "TIP 57: Trauma-Informed Care in Behavioral Health Services",
    shortTitle: "SAMHSA TIP 57",
    kind: "guidance",
    approach: null,
    citation: "SAMHSA (2014). Treatment Improvement Protocol 57. HHS Publication No. (SMA) 14-4816",
    licence: "Public domain (US government work)",
    url: "https://archive.org/download/tip-57/TIP%2057.pdf",
    format: "pdf",
    file: "tip-57.pdf",
    sha256: "9a948c836a0f5a96bb20ebd669ef4c9d2d618d282aeaba9c7c093c26c12eb208",
    committed: false,
    // Part 1, chapters 2 to 6. Part 2 is for administrators.
    pages: [55, 177],
  },
  {
    id: "who-helping-skills",
    title: "Foundational helping skills training manual",
    shortTitle: "WHO helping skills manual",
    kind: "guidance",
    approach: null,
    citation:
      "World Health Organization & UNICEF (2025). Foundational helping skills training manual: a competency-based approach for training helpers to support adults",
    licence:
      "CC BY-NC-SA 3.0 IGO: free to use, but not commercially. Downloaded for local use; not redistributed. WHO and UNICEF don't endorse Couched.",
    url: "https://iris.who.int/server/api/core/bitstreams/acb6b6d2-4028-49a8-8b93-e96071a8bbb3/content",
    format: "pdf",
    file: "who-helping-skills.pdf",
    sha256: "b3dde55d3e1a601699a41b4aaaef4d020cc9416fbc6773848396db81df52cbe9",
    committed: false,
    // The training modules.
    pages: [29, 148],
  },
  paper("dbt-substance-2008", {
    title: "Dialectical Behavior Therapy for Substance Abusers",
    shortTitle: "Dimeff & Linehan on DBT (2008)",
    approach: "dbt",
    citation:
      "Dimeff, L. A. & Linehan, M. M. (2008). Dialectical Behavior Therapy for Substance Abusers. Addiction Science & Clinical Practice, 4(2)",
    licence: "CC0",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC2797106/",
  }),
  paper("dbt-emotions-2016", {
    title:
      "Emotion Regulation in Schema Therapy and Dialectical Behavior Therapy (the parts on DBT)",
    shortTitle: "Fassbinder et al. on DBT (2016)",
    approach: "dbt",
    citation:
      "Fassbinder, E., Schweiger, U., Martius, D., Brand-de Wilde, O. & Arntz, A. (2016). Emotion Regulation in Schema Therapy and Dialectical Behavior Therapy. Frontiers in Psychology, 7:1373",
    licence: "CC BY",
    url: "https://doi.org/10.3389/fpsyg.2016.01373",
  }),
  paper("dbt-case-2024", {
    title: "Applying Dialectical Behavior Therapy: a case, with one session step by step",
    shortTitle: "A DBT case (2024)",
    approach: "dbt",
    citation:
      "Navarro-Haro, M. V., Morillo, A. A. & García-Palacios, A. (2024). Applying Dialectical Behavior Therapy as a Transdiagnostic Treatment in a Case of Borderline Personality Disorder and Eating Disorder. Journal of Clinical Psychology, 81(2)",
    licence: "CC BY 4.0",
    url: "https://doi.org/10.1002/jclp.23754",
  }),
  paper("defences-2021", {
    title: "The Hierarchy of Defense Mechanisms",
    shortTitle: "Di Giuseppe & Perry on defences (2021)",
    approach: "psychodynamic",
    citation:
      "Di Giuseppe, M. & Perry, J. C. (2021). The Hierarchy of Defense Mechanisms: Assessing Defensive Functioning With the Defense Mechanisms Rating Scales Q-Sort. Frontiers in Psychology, 12:718440",
    licence: "CC BY",
    url: "https://doi.org/10.3389/fpsyg.2021.718440",
  }),
  paper("transference-work-2014", {
    title: "Manual for Transference Work Scale",
    shortTitle: "Transference Work Scale manual (2014)",
    approach: "psychodynamic",
    citation:
      "Ulberg, R., Amlo, S. & Høglend, P. (2014). Manual for Transference Work Scale; a micro-analytical tool for therapy process analyses. BMC Psychiatry, 14:291",
    licence: "CC BY 2.0",
    url: "https://doi.org/10.1186/s12888-014-0291-y",
  }),
  paper("transference-examples-2026", {
    title: "Transference interventions in psychodynamic psychotherapy for adolescent depression",
    shortTitle: "Transference in real sessions (2026)",
    approach: "psychodynamic",
    citation:
      "Johansen, R. et al. (2026). Transference interventions in psychodynamic psychotherapy for adolescent depression: a qualitative study. Frontiers in Child and Adolescent Psychiatry, 5",
    licence: "CC BY 4.0",
    url: "https://doi.org/10.3389/frcha.2026.1789526",
  }),
  paper("psychoanalytic-competence-2015", {
    title: "Psychoanalytic core competence",
    shortTitle: "Parth & Loeffler-Stastka on psychoanalysis (2015)",
    approach: "psychodynamic",
    citation:
      "Parth, K. & Loeffler-Stastka, H. (2015). Psychoanalytic core competence. Frontiers in Psychology, 6:356",
    licence: "CC BY",
    url: "https://doi.org/10.3389/fpsyg.2015.00356",
  }),
  paper("ifs-pilot-2025", {
    title: "A pilot study of an online group-based Internal Family Systems intervention",
    shortTitle: "IFS pilot study, 10 people (2025)",
    approach: "ifs",
    citation:
      "Ally, D. et al. (2025). A pilot study of an online group-based Internal Family Systems intervention for comorbid posttraumatic stress disorder and substance use. Frontiers in Psychiatry, 16",
    licence: "CC BY 4.0",
    url: "https://doi.org/10.3389/fpsyt.2025.1544435",
  }),
  paper("ifs-shame-2026", {
    title: "Mechanistic targets of Internal Family Systems in the treatment of PTSD",
    shortTitle: "IFS study, 30 people (2026)",
    approach: "ifs",
    citation:
      "Ally, D., Tobiasz Veltz, L., Sweezy, M. et al. (2026). Mechanistic targets of Internal Family Systems in the treatment of posttraumatic stress disorder. Frontiers in Psychology, 17",
    licence: "CC BY 4.0",
    url: "https://doi.org/10.3389/fpsyg.2026.1892071",
  }),
  paper("ruptures-2020", {
    title: "Alliance Ruptures and Resolutions in Personality Disorders",
    shortTitle: "Schenk et al. on ruptures (2020)",
    approach: null,
    citation:
      "Schenk, N., Fürer, L., Zimmermann, R., Steppan, M. & Schmeck, K. (2020). Alliance Ruptures and Resolutions in Personality Disorders. Current Psychiatry Reports, 23:1",
    licence: "CC BY 4.0",
    url: "https://doi.org/10.1007/s11920-020-01212-w",
  }),
  {
    id: "annomi",
    title: "AnnoMI: expert-annotated counselling dialogues",
    shortTitle: "AnnoMI",
    kind: "examples",
    approach: null,
    citation:
      "Wu, Z. et al. (2022). Anno-MI: A Dataset of Expert-Annotated Counselling Dialogues. ICASSP 2022. Transcripts of motivational interviewing demonstration videos",
    licence: "No licence stated in the repository; downloaded for local use and never committed.",
    url: "https://raw.githubusercontent.com/uccollab/AnnoMI/main/AnnoMI-full.csv",
    format: "annomi",
    file: "annomi-full.csv",
    sha256: "3b60fec5e9d83cbb18ade0e412fb9afaef3b81724748a5d715f844bdd7432c9f",
    committed: false,
  },
];

/**
 * Without the ones named in COUCHED_LEAVE_OUT: some may be downloaded for your
 * own use, but say nothing about a site that is open to everyone.
 */
export function sourcesWithout(leaveOut: string | undefined): readonly Source[] {
  const ids = (leaveOut ?? "").split(/[\s,]+/).filter(Boolean);
  const unknown = ids.filter((id) => !ALL.some((source) => source.id === id));
  if (unknown.length)
    throw new Error(`COUCHED_LEAVE_OUT: there is no source ${unknown.join(", ")}`);
  return ALL.filter(({ id }) => !ids.includes(id));
}

export const SOURCES = sourcesWithout(process.env.COUCHED_LEAVE_OUT); // guard:allow-env-credential — names of sources, not a credential

/** Guidance on asking about suicide and keeping someone safe: for feedback on a session where it came up. */
export const RISK_GUIDANCE = ["tip-50", "suicide-advisory-2020", "safety-plan-manual"];

export function sourceById(id: string): Source | undefined {
  return SOURCES.find((source) => source.id === id);
}
