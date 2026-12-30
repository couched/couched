/**
 * What each point of view was written from, shown under an evaluation as "Where
 * this comes from". It isn't what the AI read: given pages from the manuals with
 * four different replies, it used none of them, so none are listed.
 */
import type { ApproachId } from "./approaches.js";

export interface Basis {
  from: string;
  /** Somewhere anyone can read about it for free: the thing itself, where that is allowed. */
  read: { title: string; url: string } | null;
}

export const BASIS: Record<ApproachId | "safety", Basis> = {
  cbt: {
    from: "The Cognitive Therapy Rating Scale (Young & Beck, 1980) and its revision, the CTS-R (Blackburn et al., 2001)",
    read: {
      title: "Read the scale",
      url: "https://beckinstitute.org/wp-content/uploads/2021/06/CTRS-Full-Documents.pdf",
    },
  },
  dbt: {
    from: "Dialectical Behaviour Therapy (Linehan, 1993)",
    read: {
      title: "Read Dimeff & Linehan on it (2008)",
      url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC2797106/",
    },
  },
  personCentred: {
    from: "The Person-Centred & Experiential Psychotherapy Scale (Freire, Elliott & Westwell, 2014)",
    read: {
      title: "Read its short version",
      url: "https://www.bacp.co.uk/media/5752/pceps-therapy-adherence-scale.pdf",
    },
  },
  psychodynamic: {
    from: "The Comparative Psychotherapy Process Scale (Hilsenroth et al., 2005)",
    read: {
      title: "Read SAMHSA’s chapter on psychodynamic therapy (1999)",
      url: "https://ntcrc.org/wp-content/uploads/2022/01/TIP_34_Brief_Intervention_and_Brief_Therapies_for_Substance_Abuse.pdf#page=149",
    },
  },
  general: { from: "What good therapy of any kind has in common, not one source", read: null },
  ifs: {
    from: "Internal Family Systems Therapy (Schwartz & Sweezy, 2020) and the IFS Adherence Scale",
    read: {
      title: "Read a small study that explains it (2025)",
      url: "https://doi.org/10.3389/fpsyt.2025.1544435",
    },
  },
  mi: {
    from: "The Motivational Interviewing Treatment Integrity code, MITI 4.2.1 (Moyers, Manuel & Ernst, 2014)",
    read: { title: "See the code", url: "https://casaa.unm.edu/tools/miti.html" },
  },
  act: {
    from: "The ACT Fidelity Measure (O’Neill, Latchford, McCracken & Graham, 2019)",
    read: { title: "See the measure", url: "https://contextualscience.org/act_fidelity_measure" },
  },
  safety: {
    from: "Couched’s safety guide, written after Stanley & Brown’s safety plan, SAMHSA’s TIP 50 and guidance from NICE and NHS England",
    read: {
      title: "Read NHS England’s guidance",
      url: "https://www.england.nhs.uk/long-read/staying-safe-from-suicide/",
    },
  },
};

/** Null for an approach they added by name: that is the AI's general knowledge. */
export const basisOf = (approach: string): Basis | null =>
  Object.hasOwn(BASIS, approach) ? BASIS[approach as keyof typeof BASIS] : null;
