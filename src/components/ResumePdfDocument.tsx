import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  Font,
} from "@react-pdf/renderer";
import type { OptimizedResume } from "@/lib/resume-types";
import type { ResumeProfile } from "@/lib/resume-types";

// Registra a fonte Roboto para suporte completo a Unicode e português
Font.register({
  family: "Roboto",
  fonts: [
    {
      src: "https://fonts.gstatic.com/s/roboto/v30/KFOmCnqEu92Fr1Me5Q.ttf",
      fontWeight: "normal",
    },
    {
      src: "https://fonts.gstatic.com/s/roboto/v30/KFOlCnqEu92Fr1MmEU9vAw.ttf",
      fontWeight: "bold",
    },
    {
      src: "https://fonts.gstatic.com/s/roboto/v30/KFOkCnqEu92Fr1Mu52xP.ttf",
      fontWeight: "normal",
      fontStyle: "italic",
    },
  ],
});

const styles = StyleSheet.create({
  page: {
    fontFamily: "Roboto",
    fontSize: 9.5,
    color: "#1f2937",
    paddingTop: 45,
    paddingBottom: 45,
    paddingHorizontal: 45,
    lineHeight: 1.4,
  },
  // Cabeçalho
  name: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#111827",
    textAlign: "center",
    marginBottom: 4,
  },
  contactLine: {
    fontSize: 9,
    color: "#374151",
    textAlign: "center",
    marginBottom: 2,
  },
  // Seção
  sectionContainer: {
    marginTop: 12,
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: 10.5,
    fontWeight: "bold",
    color: "#111827",
    marginBottom: 3,
  },
  sectionDivider: {
    borderBottomWidth: 0.75,
    borderBottomColor: "#111827",
    marginBottom: 6,
  },
  // Corpo de texto
  bodyText: {
    fontSize: 9.5,
    color: "#1f2937",
    lineHeight: 1.4,
    marginBottom: 3,
  },
  // Experiências
  expHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 2,
    marginTop: 5,
  },
  expRole: {
    fontSize: 10.5,
    fontWeight: "bold",
    color: "#111827",
    flex: 1,
    paddingRight: 8,
  },
  expPeriod: {
    fontSize: 8.5,
    fontStyle: "italic",
    color: "#374151",
    flexShrink: 0,
  },
  // Bullets
  bulletRow: {
    flexDirection: "row",
    marginBottom: 3,
    paddingLeft: 2,
  },
  bulletDot: {
    fontSize: 9.5,
    fontWeight: "bold",
    color: "#1f2937",
    width: 12,
    flexShrink: 0,
  },
  bulletText: {
    fontSize: 9.5,
    color: "#1f2937",
    flex: 1,
    lineHeight: 1.4,
  },
});

interface ResumePdfDocumentProps {
  profile: ResumeProfile;
  result: OptimizedResume;
}

const SectionHeader = ({ title }: { title: string }) => (
  <View style={styles.sectionContainer}>
    <Text style={styles.sectionTitle}>{title.toUpperCase()}</Text>
    <View style={styles.sectionDivider} />
  </View>
);

export const ResumePdfDocument = ({ profile, result }: ResumePdfDocumentProps) => {
  const contactParts = [profile.location, profile.phone, profile.email]
    .filter(Boolean)
    .join("   •   ");
  const cleanUrl = (url: string) => url.replace(/^https?:\/\//i, "").replace(/\/+$/, "").trim();
  const linksParts = [profile.linkedin, profile.portfolio]
    .filter(Boolean)
    .map(cleanUrl)
    .join("   •   ");

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        {/* 1. Nome */}
        <Text style={styles.name}>{profile.name || "Seu Nome"}</Text>

        {/* 2. Contatos */}
        {contactParts ? (
          <Text style={styles.contactLine}>{contactParts}</Text>
        ) : null}
        {linksParts ? (
          <Text style={styles.contactLine}>{linksParts}</Text>
        ) : null}

        {/* 3. Resumo Profissional */}
        {result.optimizedSummary ? (
          <>
            <SectionHeader title="Resumo Profissional" />
            <Text style={styles.bodyText}>{result.optimizedSummary}</Text>
          </>
        ) : null}

        {/* 4. Experiência Profissional */}
        {result.optimizedExperiences.length > 0 ? (
          <>
            <SectionHeader title="Experiência Profissional" />
            {result.optimizedExperiences.map((exp, i) => (
              <View key={i} wrap={false}>
                <View style={styles.expHeader}>
                  <Text style={styles.expRole}>
                    {exp.role}
                    {exp.company ? ` — ${exp.company}` : ""}
                  </Text>
                  {exp.period ? (
                    <Text style={styles.expPeriod}>{exp.period}</Text>
                  ) : null}
                </View>
                {exp.bullets.map((bullet, j) => (
                  <View key={j} style={styles.bulletRow}>
                    <Text style={styles.bulletDot}>•</Text>
                    <Text style={styles.bulletText}>{bullet}</Text>
                  </View>
                ))}
              </View>
            ))}
          </>
        ) : null}

        {/* 5. Formação Acadêmica */}
        {((Array.isArray(profile.education) && profile.education.length > 0) || (typeof profile.education === "string" && profile.education.trim())) ? (
          <>
            <SectionHeader title="Formação Acadêmica" />
            {Array.isArray(profile.education)
              ? profile.education.map((edu, i) => {
                  const title = [edu.degree, edu.fieldOfStudy].filter(Boolean).join(", ");
                  const header = [title, edu.institution].filter(Boolean).join(" — ");
                  return (
                    <View key={i} wrap={false} style={{ marginBottom: 4 }}>
                      <View style={styles.expHeader}>
                        <Text style={styles.expRole}>{header || "Formação"}</Text>
                        {edu.period ? (
                          <Text style={styles.expPeriod}>{edu.period}</Text>
                        ) : null}
                      </View>
                    </View>
                  );
                })
              : profile.education
                  .split("\n")
                  .filter((l) => l.trim())
                  .map((line, i) => (
                    <Text key={i} style={styles.bodyText}>{line}</Text>
                  ))}
          </>
        ) : null}

        {/* 6. Certificações */}
        {((Array.isArray(profile.certifications) && profile.certifications.length > 0) || (typeof profile.certifications === "string" && profile.certifications.trim())) ? (
          <>
            <SectionHeader title="Certificações" />
            {Array.isArray(profile.certifications)
              ? profile.certifications.map((cert, i) => {
                  const header = [cert.name, cert.issuer].filter(Boolean).join(" — ");
                  return (
                    <View key={i} wrap={false} style={{ marginBottom: 4 }}>
                      <View style={styles.expHeader}>
                        <Text style={styles.expRole}>{header || "Certificação"}</Text>
                        {cert.issueDate ? (
                          <Text style={styles.expPeriod}>{cert.issueDate}</Text>
                        ) : null}
                      </View>
                      {cert.description ? (
                        <Text style={styles.bodyText}>{cert.description}</Text>
                      ) : null}
                    </View>
                  );
                })
              : profile.certifications
                  .split("\n")
                  .filter((l) => l.trim())
                  .map((line, i) => (
                    <Text key={i} style={styles.bodyText}>{line}</Text>
                  ))}
          </>
        ) : null}

        {/* 7. Competências */}
        {result.prioritizedSkills.length > 0 ? (
          <>
            <SectionHeader title="Competências" />
            <Text style={styles.bodyText}>
              {result.prioritizedSkills.join("   •   ")}
            </Text>
          </>
        ) : null}
      </Page>
    </Document>
  );
};
