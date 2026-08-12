
export interface Experience {
  company: string;
  role: string;
  period: string;
  description: string;
}

export interface Education {
  institution: string;
  degree: string;
  fieldOfStudy: string;
  period: string;
}

export interface Certification {
  name: string;
  issuer?: string;
  issueDate?: string;
  description?: string;
  workload?: string; // Campo opcional de carga horária, ex: "40h", "20 horas"
}

export interface Language {
  language: string; // input aberto, ex: "Inglês", "Espanhol"
  level: string;    // input aberto, ex: "Avançado", "Intermediário", "Fluente"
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
  education: Education[] | string;
  certifications: Certification[] | string;
  skills: string;
  languages?: Language[]; // Seção opcional de idiomas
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
  education: [{ institution: "", degree: "", fieldOfStudy: "", period: "" }],
  certifications: [],
  skills: "",
  languages: [],
};

export interface SemanticAnalysis {
  titleMatch: { compatible: boolean; explanation: string };
  educationMatch: { required?: boolean; compatible: boolean; explanation: string };
  certificationMatch: {
    compatible: boolean;
    level: "none" | "partial" | "full" | "exceeds";
    explanation: string;
  };
  languageMatch: {
    required: boolean;
    compatible: boolean;
    level: "none" | "below" | "meets" | "exceeds";
    explanation: string;
  };
  differentials: { text: string; met: boolean }[];
}

export interface OptimizedResume {
  matchScore: number;
  originalMatchScore?: number;
  mathScore?: number;
  semanticScore?: number;
  semanticAnalysis?: SemanticAnalysis;
  matchedKeywords: string[];
  missingKeywords: string[];
  optimizedSummary: string;
  optimizedExperiences: {
    company: string;
    role: string;
    period: string;
    bullets: string[];
  }[];
  optimizedCertifications?: Certification[];
  prioritizedSkills: string[];
  recommendations: string[];
  explanation?: string;
  correctionResponse?: string;
}
