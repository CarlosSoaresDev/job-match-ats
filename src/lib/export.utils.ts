import { toast } from "sonner";
import type { Profile, OptimizedResume } from "@/lib/resume-types";

export function exportPdf(profile: Profile, jobTitle: string, result: OptimizedResume | null, previewRef: React.RefObject<HTMLDivElement | null>) {
  if (!previewRef.current) {
    toast.error("Nada para exportar ainda.");
    return;
  }
  const originalTitle = document.title;
  
  const metaTitle = jobTitle ? jobTitle.trim() : (profile.experiences[0]?.role || "Currículo");
  const metaCreator = profile.name ? profile.name.trim() : "";
  const metaKeywords = result ? result.prioritizedSkills.join(", ") : profile.skills;
  const metaDescription = result?.optimizedSummary
    ? result.optimizedSummary.split(".")[0] + "."
    : profile.summary;
  const metaCategory = "curriculo";

  const rawName = profile?.name ? profile.name.trim() : "";
  const formattedName = rawName
    ? `curriculo_${rawName.toLowerCase().replace(/\s+/g, "_")}`
    : "curriculo";

  document.title = formattedName;

  const setMetaTag = (name: string, content: string) => {
    let element = document.querySelector(`meta[name="${name}"]`);
    if (!element) {
      element = document.createElement("meta");
      element.setAttribute("name", name);
      document.head.appendChild(element);
    }
    element.setAttribute("content", content);
  };

  setMetaTag("author", metaCreator);
  setMetaTag("creator", metaCreator);
  setMetaTag("keywords", metaKeywords);
  setMetaTag("description", metaDescription);
  setMetaTag("category", metaCategory);

  window.print();
  setTimeout(() => {
    document.title = originalTitle;
  }, 1000);
}

export function ensureUrl(url: string) {
  if (!url) return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  return trimmed.startsWith("http://") || trimmed.startsWith("https://")
    ? trimmed
    : `https://${trimmed}`;
}

export async function exportDocx(profile: Profile, jobTitle: string, result: OptimizedResume | null) {
  if (!profile) {
    toast.error("Nada para exportar ainda.");
    return;
  }

  const {
    Document,
    Packer,
    Paragraph,
    TextRun,
    HeadingLevel,
    AlignmentType,
    BorderStyle,
    ExternalHyperlink,
  } = await import("docx");

  const metaTitle = jobTitle ? jobTitle.trim() : (profile.experiences[0]?.role || "Currículo");
  const metaCreator = profile.name ? profile.name.trim() : "";
  const metaKeywords = result?.prioritizedSkills
    ? result.prioritizedSkills.join(", ")
    : (profile.skills || "");
  const metaDescription = result?.optimizedSummary
    ? result.optimizedSummary.split(".")[0] + "."
    : profile.summary;
  const metaCategory = "curriculo";

  const rawName = profile?.name ? profile.name.trim() : "";
  const fileName = rawName
    ? `curriculo_${rawName.toLowerCase().replace(/\s+/g, "_")}.docx`
    : "curriculo.docx";

  const contactParts = [profile.location, profile.phone, profile.email]
    .filter(Boolean)
    .join("   •   ");

  const sectionTitleStyle = {
    border: {
      bottom: { color: "111827", space: 6, style: BorderStyle.SINGLE, size: 12 },
    },
    spacing: { before: 360, after: 140 },
  };

  const children: any[] = [];

  children.push(
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { after: 100 },
      children: [
        new TextRun({
          text: profile.name || "Seu Nome",
          bold: true,
          size: 40,
          color: "111827",
          font: "Arial",
        }),
      ],
    })
  );

  if (contactParts) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: contactParts,
            size: 20,
            color: "374151",
            font: "Arial",
          }),
        ],
      })
    );
  }

  if (profile.linkedin || profile.portfolio) {
    const linkRuns: any[] = [];

    if (profile.linkedin) {
      linkRuns.push(
        new ExternalHyperlink({
          link: ensureUrl(profile.linkedin),
          children: [
            new TextRun({
              text: profile.linkedin,
              size: 20,
              color: "1D4ED8",
              underline: { type: "single" },
              font: "Arial",
            }),
          ],
        })
      );
    }

    if (profile.linkedin && profile.portfolio) {
      linkRuns.push(
        new TextRun({
          text: "   •   ",
          size: 20,
          color: "374151",
          font: "Arial",
        })
      );
    }

    if (profile.portfolio) {
      linkRuns.push(
        new ExternalHyperlink({
          link: ensureUrl(profile.portfolio),
          children: [
            new TextRun({
              text: profile.portfolio,
              size: 20,
              color: "1D4ED8",
              underline: { type: "single" },
              font: "Arial",
            }),
          ],
        })
      );
    }

    children.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { after: 200 },
        children: linkRuns,
      })
    );
  }

  const summaryText = result?.optimizedSummary || profile.summary;
  if (summaryText) {
    children.push(
      new Paragraph({
        ...sectionTitleStyle,
        children: [
          new TextRun({
            text: "RESUMO PROFISSIONAL",
            bold: true,
            size: 24,
            color: "111827",
            font: "Arial",
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        spacing: { before: 80, after: 200, line: 300 },
        children: [
          new TextRun({
            text: summaryText,
            size: 20,
            color: "374151",
            font: "Arial",
          }),
        ],
      })
    );
  }

  const experiencesToExport = result?.optimizedExperiences !== undefined
    ? result.optimizedExperiences
    : (profile.experiences || []).map((exp) => ({
        company: exp.company,
        role: exp.role,
        period: exp.period,
        bullets: (exp.description || "").split("\n").filter(Boolean),
      }));

  if (experiencesToExport.length > 0) {
    children.push(
      new Paragraph({
        ...sectionTitleStyle,
        children: [
          new TextRun({
            text: "EXPERIÊNCIA PROFISSIONAL",
            bold: true,
            size: 24,
            color: "111827",
            font: "Arial",
          }),
        ],
      })
    );

    for (const exp of experiencesToExport) {
      children.push(
        new Paragraph({
          spacing: { before: 200, after: 40 },
          children: [
            new TextRun({
              text: `${exp.role}${exp.company ? ` — ${exp.company}` : ""}`,
              bold: true,
              size: 22,
              color: "111827",
              font: "Arial",
            }),
          ],
        })
      );

      if (exp.period) {
        children.push(
          new Paragraph({
            spacing: { after: 80 },
            children: [
              new TextRun({
                text: exp.period,
                italics: true,
                size: 19,
                color: "4B5563",
                font: "Arial",
              }),
            ],
          })
        );
      }

      for (const bullet of exp.bullets) {
        const cleanBullet = bullet.replace(/^[\s•*-]+/, "").replace(/^[.\s]+/, "").trim();
        if (!cleanBullet) continue;
        children.push(
          new Paragraph({
            bullet: { level: 0 },
            alignment: AlignmentType.JUSTIFIED,
            spacing: { before: 30, after: 100, line: 280 },
            children: [
              new TextRun({
                text: cleanBullet,
                size: 20,
                color: "1F2937",
                font: "Arial",
              }),
            ],
          })
        );
      }
    }
  }

  const hasEducation = (Array.isArray(profile.education) && profile.education.length > 0) || (typeof profile.education === "string" && profile.education.trim());
  if (hasEducation) {
    children.push(
      new Paragraph({
        ...sectionTitleStyle,
        children: [
          new TextRun({
            text: "FORMAÇÃO ACADÊMICA",
            bold: true,
            size: 24,
            color: "111827",
            font: "Arial",
          }),
        ],
      })
    );

    if (Array.isArray(profile.education)) {
      for (const edu of profile.education) {
        const title = [edu.degree, edu.fieldOfStudy].filter(Boolean).join(", ");
        const header = [title, edu.institution].filter(Boolean).join(" — ");
        const text = [header, edu.period ? `(${edu.period})` : ""].filter(Boolean).join(" ");
        if (text) {
          children.push(
            new Paragraph({
              alignment: AlignmentType.JUSTIFIED,
              spacing: { before: 50, after: 100, line: 280 },
              children: [
                new TextRun({
                  text,
                  size: 20,
                  color: "374151",
                  font: "Arial",
                }),
              ],
            })
          );
        }
      }
    } else {
      for (const line of profile.education.split("\n").filter((l) => l.trim())) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            spacing: { before: 50, after: 100, line: 280 },
            children: [
              new TextRun({
                text: line,
                size: 20,
                color: "374151",
                font: "Arial",
              }),
            ],
          })
        );
      }
    }
  }

  const certsToExport = result?.optimizedCertifications !== undefined
    ? result.optimizedCertifications
    : Array.isArray(profile.certifications)
    ? profile.certifications
    : typeof profile.certifications === "string" && profile.certifications.trim()
    ? profile.certifications.split("\n").map((line) => ({ name: line.trim(), issuer: "", issueDate: "", description: "" }))
    : [];

  const validCertsToExport = Array.isArray(certsToExport)
    ? certsToExport.filter((c) => (c.name && c.name.trim()) || (c.description && c.description.trim()))
    : [];

  if (validCertsToExport.length > 0) {
    children.push(
      new Paragraph({
        ...sectionTitleStyle,
        children: [
          new TextRun({
            text: "CERTIFICAÇÕES",
            bold: true,
            size: 24,
            color: "111827",
            font: "Arial",
          }),
        ],
      })
    );

    for (const cert of validCertsToExport) {
      const restParts = [cert.issuer, cert.workload].filter(Boolean).join(" — ");
      const restWithDate = [restParts, cert.issueDate ? `(${cert.issueDate})` : ""].filter(Boolean).join(" ");
      const fullRest = [restWithDate, cert.description].filter(Boolean).join(" | ");

      const paragraphRuns = [
        new TextRun({
          text: cert.name || "Certificação",
          bold: true,
          size: 20,
          color: "111827",
          font: "Arial",
        }),
      ];

      if (fullRest) {
        paragraphRuns.push(
          new TextRun({
            text: ` — ${fullRest}`,
            bold: false,
            size: 20,
            color: "374151",
            font: "Arial",
          })
        );
      }

      children.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { before: 40, after: 80, line: 260 },
          children: paragraphRuns,
        })
      );
    }
  }

  // Seção de Idiomas (após Certificações)
  const validLanguages = Array.isArray(profile.languages)
    ? profile.languages.filter((l) => l.language || l.level)
    : [];

  if (validLanguages.length > 0) {
    children.push(
      new Paragraph({
        ...sectionTitleStyle,
        children: [
          new TextRun({
            text: "IDIOMAS",
            bold: true,
            size: 24,
            color: "111827",
            font: "Arial",
          }),
        ],
      })
    );

    for (const lang of validLanguages) {
      const line = [lang.language, lang.level].filter(Boolean).join(" — ");
      if (line) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            spacing: { before: 50, after: 100, line: 280 },
            children: [
              new TextRun({
                text: line,
                size: 20,
                color: "374151",
                font: "Arial",
              }),
            ],
          })
        );
      }
    }
  }

  const skillsList = result?.prioritizedSkills
    ? result.prioritizedSkills.join(" • ")
    : (profile.skills || "").split(/,\s*|\n/).map((s) => s.trim()).filter(Boolean).join(" • ");

  if (skillsList) {
    children.push(
      new Paragraph({
        ...sectionTitleStyle,
        children: [
          new TextRun({
            text: "COMPETÊNCIAS",
            bold: true,
            size: 24,
            color: "111827",
            font: "Arial",
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        spacing: { before: 60, after: 160, line: 280 },
        children: [
          new TextRun({
            text: skillsList,
            size: 20,
            color: "374151",
            font: "Arial",
          }),
        ],
      })
    );
  }

  const doc = new Document({
    title: metaTitle,
    creator: metaCreator,
    description: metaDescription,
    keywords: metaKeywords,
    ...(metaCategory ? { category: metaCategory as any } : {}),
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1020,
              right: 1020,
              bottom: 1020,
              left: 1020,
            },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast.success("Download do arquivo editável (.docx) com metadados concluído!");
}
