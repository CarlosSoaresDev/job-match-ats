import type { OptimizedResume } from "@/lib/resume.functions";

export interface Experience {
  company: string;
  role: string;
  period: string;
  description: string;
}

export interface Profile {
  name: string;
  email: string;
  phone: string;
  linkedin: string;
  portfolio: string;
  location: string;
  summary: string;
  experiences: Experience[];
  education: string;
  certifications: string;
  skills: string;
}

export const EMPTY_PROFILE: Profile = {
  name: "",
  email: "",
  phone: "",
  linkedin: "",
  portfolio: "",
  location: "",
  summary: "",
  experiences: [{ company: "", role: "", period: "", description: "" }],
  education: "",
  certifications: "",
  skills: "",
};

export interface OptimizedResume {
  matchScore: number;
  originalMatchScore?: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  optimizedSummary: string;
  optimizedExperiences: {
    company: string;
    role: string;
    period: string;
    bullets: string[];
  }[];
  prioritizedSkills: string[];
  recommendations: string[];
}
