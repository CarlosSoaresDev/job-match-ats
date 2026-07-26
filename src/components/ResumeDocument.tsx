import { forwardRef } from "react";
import type { OptimizedResume, Profile } from "@/lib/resume-types";

interface Props {
  profile: Profile;
  result: OptimizedResume;
}

function cleanDisplayUrl(url: string): string {
  if (!url) return "";
  return url.replace(/^https?:\/\//i, "").replace(/\/+$/, "").trim();
}

function ensureUrl(url: string): string {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `https://${url}`;
}

export const ResumeDocument = forwardRef<HTMLDivElement, Props>(function ResumeDocument(
  { profile, result },
  ref,
) {
  const contactLine = [profile.location, profile.phone, profile.email]
    .filter(Boolean)
    .join(" • ");

  const cleanLinkedin = cleanDisplayUrl(profile.linkedin);
  const cleanPortfolio = cleanDisplayUrl(profile.portfolio);

  return (
    <div ref={ref} className="resume-doc">
      <header>
        <h1>{profile.name || "Seu Nome"}</h1>
        {contactLine && <p>{contactLine}</p>}
        {(cleanLinkedin || cleanPortfolio) && (
          <p className="links-row">
            {cleanLinkedin && (
              <a href={ensureUrl(profile.linkedin)} target="_blank" rel="noopener noreferrer">
                {cleanLinkedin}
              </a>
            )}
            {cleanLinkedin && cleanPortfolio && <span> • </span>}
            {cleanPortfolio && (
              <a href={ensureUrl(profile.portfolio)} target="_blank" rel="noopener noreferrer">
                {cleanPortfolio}
              </a>
            )}
          </p>
        )}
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
