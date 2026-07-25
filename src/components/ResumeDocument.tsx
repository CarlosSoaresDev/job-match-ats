import { forwardRef } from "react";
import type { OptimizedResume, Profile } from "@/lib/resume-types";

interface Props {
  profile: Profile;
  result: OptimizedResume;
}

export const ResumeDocument = forwardRef<HTMLDivElement, Props>(function ResumeDocument(
  { profile, result },
  ref,
) {
  const contactLine = [profile.location, profile.phone, profile.email]
    .filter(Boolean)
    .join(" • ");
  const links = [profile.linkedin, profile.portfolio].filter(Boolean).join(" • ");

  return (
    <div ref={ref} className="resume-doc">
      <header>
        <h1>{profile.name || "Seu Nome"}</h1>
        {contactLine && <p>{contactLine}</p>}
        {links && <p>{links}</p>}
      </header>

      {result.optimizedSummary && (
        <>
          <h2>Resumo Profissional</h2>
          <p>{result.optimizedSummary}</p>
        </>
      )}

      {result.optimizedExperiences.length > 0 && (
        <>
          <h2>Experiência Profissional</h2>
          {result.optimizedExperiences.map((exp, i) => (
            <div key={i} style={{ marginBottom: 12 }}>
              <h3>
                {exp.role}
                {exp.company ? ` — ${exp.company}` : ""}
              </h3>
              {exp.period && (
                <p style={{ margin: 0, fontStyle: "italic", fontSize: "10pt" }}>{exp.period}</p>
              )}
              <ul>
                {exp.bullets.map((b, j) => (
                  <li key={j}>{b}</li>
                ))}
              </ul>
            </div>
          ))}
        </>
      )}

      {profile.education && (
        <>
          <h2>Formação Acadêmica</h2>
          {profile.education.split("\n").map((line, i) => (
            <p key={i} style={{ margin: "2px 0" }}>
              {line}
            </p>
          ))}
        </>
      )}

      {profile.certifications && (
        <>
          <h2>Certificações</h2>
          {profile.certifications.split("\n").map((line, i) => (
            <p key={i} style={{ margin: "2px 0" }}>
              {line}
            </p>
          ))}
        </>
      )}

      {result.prioritizedSkills.length > 0 && (
        <>
          <h2>Competências</h2>
          <p>{result.prioritizedSkills.join(" • ")}</p>
        </>
      )}
    </div>
  );
});
