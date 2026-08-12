import { useState, useEffect, useRef } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { EMPTY_PROFILE, type Profile, type OptimizedResume } from "@/lib/resume-types";
import { optimizeResume, analyzeOriginalResume, importLinkedInPdf } from "@/lib/resume.functions";
import { exportPdf, exportDocx } from "@/lib/export.utils";

const STORAGE_KEY = "ats-resume-profile-v1";

const PHASE_MESSAGES_ANALYSIS = [
  [
    "🔍 Lendo a mente do recrutador e decifrando a vaga...",
    "🕵️‍♂️ Rastreando palavras secretas e códigos da vaga...",
    "🚀 Decodificando os requisitos como um detetive experiente...",
  ],
  [
    "⚡ Cruzando seus superpoderes com as exibições da vaga...",
    "🧪 Misturando química profissional e calculando a compatibilidade...",
    "🎯 Alinhando constelações para medir seu Match de carreira...",
  ],
  [
    "📊 Polindo as estatísticas finais e gerando o veredito...",
    "🏆 Preparando um diagnóstico digno de um troféu...",
    "✨ Dando o toque de ouro nas suas recomendações personalizadas...",
  ],
];

const PHASE_MESSAGES_OPTIMIZATION = [
  [
    "✍️ Pegando a caneta mágica para reescrever seu resumo...",
    "🎨 Esculpindo suas experiências com palavras de alto impacto...",
    "💎 Transformando descrições comuns em conquistas brilhantes...",
  ],
  [
    "🔮 Injetando palavras-chave estratégicas para encantar os robôs ATS...",
    "🛡️ Blindando seu currículo contra os algoritmos dos recrutadores...",
    "🚀 Turbinando suas competências para o topo da lista de candidatos...",
  ],
  [
    "✨ Aplicando o perfume final de aprovação no seu currículo...",
    "🎉 Quase lá! Deixando seu currículo pronto para fazer o recrutador ligar...",
    "🌟 Ajustando os últimos detalhes para a sua vaga dos sonhos...",
  ],
];

const PHASE_MESSAGES_IMPORT = [
  [
    "📄 Abrindo o documento e digitalizando as estruturas de dados...",
    "🧐 Decodificando seu histórico profissional direto do arquivo...",
    "📥 Extraindo os textos do currículo com precisão cirúrgica...",
  ],
  [
    "🤖 Inteligência artificial organizando suas experiências e conquistas...",
    "🧩 Encaixando datas, cargos e habilidades nos campos certos...",
    "⚡ Mapeando seu perfil para garantir máxima compatibilidade...",
  ],
  [
    "✨ Lapidando as informações finais e preparando seu formulário...",
    "🚀 Quase pronto! Formatando os últimos detalhes do seu currículo...",
    "🎯 Finalizando o preenchimento automático do seu perfil...",
  ],
];

export function useAtsFlow() {
  const [profile, setProfile] = useState<Profile>(EMPTY_PROFILE);
  const [jobTitle, setJobTitle] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [result, setResult] = useState<OptimizedResume | null>(null);
  const [analysisResult, setAnalysisResult] = useState<OptimizedResume | null>(null);
  const [ignoredKeywords, setIgnoredKeywords] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [tab, setTab] = useState("profile");
  const [importing, setImporting] = useState(false);
  const [allowCreativeAdaptation, setAllowCreativeAdaptation] = useState(false);
  const [showLinkedInInfo, setShowLinkedInInfo] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [correctionPrompt, setCorrectionPrompt] = useState("");
  const [correctionHistory, setCorrectionHistory] = useState<string[]>([]);
  const [correcting, setCorrecting] = useState(false);
  const [showCorrectionBox, setShowCorrectionBox] = useState(false);
  const [showCreativeOption, setShowCreativeOption] = useState(false);
  const [showReoptimizeOption, setShowReoptimizeOption] = useState(false);

  const [progressPercent, setProgressPercent] = useState(0);
  const [progressPhaseText, setProgressPhaseText] = useState("");
  const [progressTitle, setProgressTitle] = useState("");

  const previewRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const analyzeFn = useServerFn(analyzeOriginalResume);
  const optimizeFn = useServerFn(optimizeResume);
  const importPdf = useServerFn(importLinkedInPdf);

  const isFormValid = Boolean(
    profile?.name?.trim() &&
    profile?.email?.trim() &&
    jobDescription?.trim()?.length >= 10
  );

  const validate = (): string | null => {
    if (!profile.name.trim()) return "Informe seu nome na aba Perfil.";
    if (!profile.email.trim()) return "Informe seu e-mail na aba Perfil.";
    if (!profile.skills.trim()) return "Liste ao menos algumas competências no Perfil.";
    const hasExp = profile.experiences.some(
      (e) => e.role.trim() && e.company.trim() && e.description.trim(),
    );
    if (!hasExp) return "Adicione pelo menos uma experiência completa no Perfil.";
    if (jobDescription.trim().length < 10)
      return "Cole a descrição da vaga na aba Vaga.";

    // Validações rígidamente impostas para limites máximos de caracteres
    if ((profile.summary || "").length > 2000)
      return "O Resumo Profissional excedeu o limite máximo de 2.000 caracteres. Reduza o texto antes de prosseguir.";

    if ((profile.skills || "").length > 1000)
      return "O campo de Competências excedeu o limite máximo de 1.000 caracteres. Reduza o texto antes de prosseguir.";

    for (let i = 0; i < profile.experiences.length; i++) {
      if ((profile.experiences[i].description || "").length > 2000) {
        return `A Experiência ${i + 1} ("${profile.experiences[i].role || "Experiência"}") excedeu o limite máximo de 2.000 caracteres. Reduza o texto.`;
      }
    }

    const certsList = Array.isArray(profile.certifications) ? profile.certifications : [];
    for (let i = 0; i < certsList.length; i++) {
      if ((certsList[i].description || "").length > 200) {
        return `A descrição da Certificação ${i + 1} ("${certsList[i].name || "Certificação"}") excedeu o limite máximo de 200 caracteres. Reduza o texto.`;
      }
    }

    if ((jobDescription || "").length > 5000)
      return "A Descrição da Vaga excedeu o limite máximo de 5.000 caracteres. Reduza o texto na aba Vaga.";

    return null;
  };

  const handleRemoveKeyword = (kwToRemove: string) => {
    if (!kwToRemove) return;
    const lowerKw = kwToRemove.toLowerCase().trim();
    const updatedIgnored = Array.from(new Set([...ignoredKeywords, lowerKw]));
    setIgnoredKeywords(updatedIgnored);

    const updateResumeKeywords = (targetResult: OptimizedResume) => {
      const newMatched = targetResult.matchedKeywords.filter(
        (k) => k.toLowerCase().trim() !== lowerKw
      );
      const newMissing = targetResult.missingKeywords.filter(
        (k) => k.toLowerCase().trim() !== lowerKw
      );
      const totalKeywords = newMatched.length + newMissing.length;
      const newMathScore =
        totalKeywords > 0
          ? Math.round((newMatched.length / totalKeywords) * 100)
          : 0;

      const semanticPart = targetResult.semanticScore ?? targetResult.matchScore;
      const newFinalScore = Math.round(newMathScore * 0.8 + semanticPart * 0.2);

      return {
        ...targetResult,
        matchedKeywords: newMatched,
        missingKeywords: newMissing,
        mathScore: newMathScore,
        matchScore: Math.min(100, Math.max(0, newFinalScore)),
      };
    };

    const baseAnalysis = analysisResult || (result ? {
      ...result,
      matchScore: result.originalMatchScore ?? result.matchScore,
    } : null);

    let updatedAnalysis: OptimizedResume | null = null;
    if (baseAnalysis) {
      updatedAnalysis = updateResumeKeywords(baseAnalysis);
      setAnalysisResult(updatedAnalysis);
    }

    if (result) {
      const updatedResult = updateResumeKeywords(result);
      if (updatedAnalysis) {
        updatedResult.originalMatchScore = updatedAnalysis.matchScore;
      }
      setResult(updatedResult);
    }

    toast.info(`Palavra-chave "${kwToRemove}" removida e pontuação recalculada.`);
  };

  const handleApplyCorrection = async () => {
    const trimmedPrompt = correctionPrompt.trim();
    if (!trimmedPrompt) {
      toast.error("Digite o que deseja corrigir antes de enviar.");
      return;
    }

    let updatedHistory = [...correctionHistory];
    if (!updatedHistory.includes(trimmedPrompt)) {
      updatedHistory.push(trimmedPrompt);
    }
    updatedHistory = updatedHistory.slice(-10);

    setCorrecting(true);
    toast.info("Reanalisando e aplicando correções...");
    try {
      const res = await optimizeFn({
        data: {
          profile,
          jobTitle,
          jobDescription,
          allowCreativeAdaptation,
          correctionPrompt: trimmedPrompt,
          correctionHistory: updatedHistory,
          ignoredKeywords,
          currentOptimized: result,
        },
      });

      const finalResult: OptimizedResume = {
        ...res,
        originalMatchScore: analysisResult ? analysisResult.matchScore : res.originalMatchScore,
      };

      setResult(finalResult);
      setCorrectionHistory(updatedHistory);
      toast.success("Currículo corrigido e reanalisado com sucesso! 🎉");
      setCorrectionPrompt("");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Erro desconhecido";
      toast.error("Falha ao reanalisar: " + msg);
    } finally {
      setCorrecting(false);
    }
  };

  const handlePdfImport = async (file: File) => {
    const validExtensions = [".pdf", ".doc", ".docx"];
    const validMimes = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];

    const hasValidExt = validExtensions.some((ext) =>
      file.name.toLowerCase().endsWith(ext)
    );

    if (!hasValidExt && !validMimes.includes(file.type)) {
      toast.error("Envie um arquivo em formato PDF, DOC ou DOCX.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Arquivo muito grande (máx 10MB).");
      return;
    }
    setImporting(true);
    const stopProgress = startProgressSimulation(
      "Importando seu Perfil com IA",
      PHASE_MESSAGES_IMPORT
    );

    try {
      const buf = await file.arrayBuffer();
      let binary = "";
      const bytes = new Uint8Array(buf);
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      const fileBase64 = btoa(binary);
      const extracted = await importPdf({
        data: {
          fileBase64,
          pdfBase64: fileBase64,
          fileName: file.name,
          fileType: file.type,
        },
      });
      await stopProgress();
      setProfile({
        ...extracted,
        experiences:
          extracted.experiences.length > 0
            ? extracted.experiences
            : EMPTY_PROFILE.experiences,
        education:
          Array.isArray(extracted.education) && extracted.education.length > 0
            ? extracted.education
            : EMPTY_PROFILE.education,
        certifications:
          Array.isArray(extracted.certifications) && extracted.certifications.length > 0
            ? extracted.certifications
            : EMPTY_PROFILE.certifications,
      });
      setTab("profile");
      toast.success("Perfil importado — revise e edite antes de analisar.");
    } catch (e) {
      await stopProgress();
      const msg = e instanceof Error ? e.message : "Erro desconhecido";
      toast.error("Falha ao importar arquivo: " + msg);
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // Carrega os dados persistidos no LocalStorage ao montar a página
  useEffect(() => {
    try {
      const rawProfile = localStorage.getItem(STORAGE_KEY);
      if (rawProfile) setProfile(JSON.parse(rawProfile));

      const rawTitle = localStorage.getItem("ats-resume-title-v1");
      if (rawTitle) setJobTitle(rawTitle);
      
      const rawJob = localStorage.getItem("ats-resume-job-v1");
      if (rawJob) setJobDescription(rawJob);

      const rawAnalysis = localStorage.getItem("ats-resume-analysis-v1");
      if (rawAnalysis) {
        const parsed = JSON.parse(rawAnalysis);
        if (parsed && typeof parsed === "object" && typeof parsed.matchScore === "number") {
          setAnalysisResult(parsed);
        }
      }
      
      const rawResult = localStorage.getItem("ats-resume-result-v1");
      if (rawResult) {
        const parsed = JSON.parse(rawResult);
        if (parsed && typeof parsed === "object" && typeof parsed.matchScore === "number") {
          setResult(parsed);
        }
      }

      const rawIgnored = localStorage.getItem("ats-resume-ignored-v1");
      if (rawIgnored) {
        const parsedIgnored = JSON.parse(rawIgnored);
        if (Array.isArray(parsedIgnored)) {
          setIgnoredKeywords(parsedIgnored);
        }
      }

      const rawTab = localStorage.getItem("ats-resume-tab-v1");
      if (rawTab) {
        if (rawTab === "analysis" || rawTab === "optimization" || rawTab === "profile" || rawTab === "job") {
          setTab(rawTab);
        } else if (rawTab === "result") {
          setTab("optimization");
        }
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (profile && profile !== EMPTY_PROFILE) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
      } catch {
        // ignore
      }
    }
  }, [profile]);

  useEffect(() => {
    try {
      localStorage.setItem("ats-resume-title-v1", jobTitle);
    } catch {
      // ignore
    }
  }, [jobTitle]);

  useEffect(() => {
    try {
      localStorage.setItem("ats-resume-job-v1", jobDescription);
    } catch {
      // ignore
    }
  }, [jobDescription]);

  useEffect(() => {
    try {
      if (analysisResult) {
        localStorage.setItem("ats-resume-analysis-v1", JSON.stringify(analysisResult));
      }
    } catch {
      // ignore
    }
  }, [analysisResult]);

  useEffect(() => {
    try {
      if (result) {
        localStorage.setItem("ats-resume-result-v1", JSON.stringify(result));
      }
    } catch {
      // ignore
    }
  }, [result]);

  useEffect(() => {
    try {
      localStorage.setItem("ats-resume-ignored-v1", JSON.stringify(ignoredKeywords));
    } catch {
      // ignore
    }
  }, [ignoredKeywords]);

  useEffect(() => {
    try {
      localStorage.setItem("ats-resume-tab-v1", tab);
    } catch {
      // ignore
    }
  }, [tab]);

  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const startProgressSimulation = (
    title: string,
    phrasesList: string[][]
  ) => {
    if (progressIntervalRef.current) {
      clearInterval(progressIntervalRef.current);
    }

    setProgressPercent(0);
    setProgressTitle(title);

    const getRandomPhrase = (phaseIdx: number) => {
      const options = phrasesList[phaseIdx];
      return options[Math.floor(Math.random() * options.length)];
    };

    const phrase1 = getRandomPhrase(0);
    const phrase2 = getRandomPhrase(1);
    const phrase3 = getRandomPhrase(2);

    const WAITING_MESSAGES_90 = [
      "⏳ Falta muito pouco, a IA está polindo os detalhes do texto...",
      "🚀 Estamos quase lá! Refinando a coerência e clareza das frases...",
      "🤖 A IA está pensando e organizando seu currículo...",
      "✨ Quase pronto! Ajustando os últimos alinhamentos...",
      "🔍 Finalizando as verificações de compatibilidade...",
    ];
    let waitingIdx = 0;

    let current = 0;

    if (current < 35) {
      setProgressPhaseText(phrase1);
    } else if (current < 70) {
      setProgressPhaseText(phrase2);
    } else if (current < 90) {
      setProgressPhaseText(phrase3);
    } else {
      setProgressPhaseText(WAITING_MESSAGES_90[waitingIdx % WAITING_MESSAGES_90.length]);
      waitingIdx++;
    }

    const updateProgress = () => {
      let nextIncrement = 1;
      let delay = 400;

      if (current < 35) {
        nextIncrement = Math.floor(Math.random() * 3) + 2; // 2% a 4%
        delay = 400;
      } else if (current < 65) {
        nextIncrement = 1;
        delay = 700;
      } else if (current < 85) {
        nextIncrement = 1;
        delay = 1200;
      } else if (current < 95) {
        nextIncrement = 1;
        delay = 2000;
      } else if (current < 99) {
        nextIncrement = 1;
        delay = 3500;
      } else {
        nextIncrement = 0;
        delay = 3000; // Alterna frases a cada 3s no 99%
      }

      current = Math.min(current + nextIncrement, 99);
      setProgressPercent(current);

      if (current < 35) {
        setProgressPhaseText(phrase1);
      } else if (current < 70) {
        setProgressPhaseText(phrase2);
      } else if (current < 90) {
        setProgressPhaseText(phrase3);
      } else {
        setProgressPhaseText(WAITING_MESSAGES_90[waitingIdx % WAITING_MESSAGES_90.length]);
        waitingIdx++;
      }

      progressIntervalRef.current = setTimeout(updateProgress, delay);
    };

    progressIntervalRef.current = setTimeout(updateProgress, 200);

    return () => {
      if (progressIntervalRef.current) {
        clearTimeout(progressIntervalRef.current as unknown as number);
      }
      return new Promise<void>((resolve) => {
        let finishCurrent = current;
        if (finishCurrent >= 100) {
          setProgressPercent(100);
          resolve();
          return;
        }
        const finishInterval = setInterval(() => {
          finishCurrent += 6; // avança rápido de 6 em 6%
          if (finishCurrent >= 100) {
            finishCurrent = 100;
            setProgressPercent(100);
            clearInterval(finishInterval);
            setTimeout(() => {
              resolve();
            }, 180); // breve pausa no 100% para o usuário visualizar a conclusão
          } else {
            setProgressPercent(finishCurrent);
          }
        }, 30);
      });
    };
  };

  const runAnalysis = async () => {
    const err = validate();
    if (err) {
      toast.error(err);
      return;
    }
    setAnalyzing(true);
    setAnalysisResult(null);
    setResult(null);
    setCorrectionHistory([]);
    setCorrectionPrompt("");
    setIgnoredKeywords([]);
    setTab("analysis");
    try {
      localStorage.removeItem("ats-resume-analysis-v1");
      localStorage.removeItem("ats-resume-result-v1");
      localStorage.removeItem("ats-resume-ignored-v1");
    } catch {
      // ignore
    }

    const stopProgress = startProgressSimulation(
      "Analisando Aderência Inicial",
      PHASE_MESSAGES_ANALYSIS
    );

    try {
      const output = await analyzeFn({
        data: { profile, jobTitle, jobDescription, ignoredKeywords: [] },
      });
      await stopProgress();
      if (!output || typeof output !== "object") {
        throw new Error("Resposta inválida recebida do servidor.");
      }
      setAnalysisResult(output);
      toast.success(`Análise concluída — Match Inicial: ${output.matchScore}%`);
    } catch (e: any) {
      await stopProgress();
      console.error("Erro em runAnalysis:", e);
      const msg = e?.message || e?.statusText || (typeof e === "string" ? e : "Falha na comunicação com o servidor.");
      if (/429/.test(msg))
        toast.error("Limite de uso atingido. Tente novamente em instantes.");
      else if (/402/.test(msg))
        toast.error("Créditos de IA esgotados. Adicione créditos ao workspace.");
      else toast.error("Erro na Análise: " + msg);
    } finally {
      setAnalyzing(false);
    }
  };

  const runOptimization = async () => {
    const err = validate();
    if (err) {
      toast.error(err);
      return;
    }

    if (!analysisResult) {
      toast.error("Realize primeiro a Análise de Compatibilidade antes de otimizar o currículo.");
      setTab("analysis");
      return;
    }

    setLoading(true);
    setCorrectionHistory([]);
    setTab("optimization");

    const stopProgress = startProgressSimulation(
      "Otimizando seu Currículo com IA",
      PHASE_MESSAGES_OPTIMIZATION
    );

    try {
      const existingKws = analysisResult ? {
        hardSkills: analysisResult.hardSkills || [],
        softSkills: analysisResult.softSkills || [],
        all: analysisResult.jobKeywords || [],
      } : undefined;

      const output = await optimizeFn({
        data: {
          profile,
          jobTitle,
          jobDescription,
          allowCreativeAdaptation,
          ignoredKeywords,
          existingKeywords: existingKws,
          currentOptimized: analysisResult,
        },
      });
      await stopProgress();
      if (!output || typeof output !== "object") {
        throw new Error("Resposta inválida recebida do servidor.");
      }

      const initialAnalysisScore = analysisResult.matchScore;

      const finalResult: OptimizedResume = {
        ...output,
        originalMatchScore: initialAnalysisScore,
      };

      if (!analysisResult) {
        setAnalysisResult({
          ...output,
          matchScore: initialAnalysisScore,
          originalMatchScore: initialAnalysisScore,
        });
      }

      setResult(finalResult);
      toast.success(`Currículo otimizado com sucesso — Novo Match: ${output.matchScore}% 🎉`);
    } catch (e: any) {
      await stopProgress();
      console.error("Erro em runOptimization:", e);
      const msg = e?.message || e?.statusText || (typeof e === "string" ? e : "Falha na comunicação com o servidor.");
      if (/429/.test(msg))
        toast.error("Limite de uso atingido. Tente novamente em instantes.");
      else if (/402/.test(msg))
        toast.error("Créditos de IA esgotados. Adicione créditos ao workspace.");
      else toast.error("Erro na Otimização: " + msg);
    } finally {
      setLoading(false);
    }
  };

  const handleExportPdf = () => {
    exportPdf(profile, jobTitle, result, previewRef);
  };

  const handleExportDocx = () => {
    if (result) {
      exportDocx(profile, jobTitle, result);
    }
  };

  return {
    profile,
    setProfile,
    jobTitle,
    setJobTitle,
    jobDescription,
    setJobDescription,
    result,
    analysisResult,
    loading,
    analyzing,
    tab,
    setTab,
    importing,
    allowCreativeAdaptation,
    setAllowCreativeAdaptation,
    showLinkedInInfo,
    setShowLinkedInInfo,
    showInstructions,
    setShowInstructions,
    correctionPrompt,
    setCorrectionPrompt,
    correcting,
    showCorrectionBox,
    setShowCorrectionBox,
    showCreativeOption,
    setShowCreativeOption,
    showReoptimizeOption,
    setShowReoptimizeOption,
    progressPercent,
    progressPhaseText,
    progressTitle,
    previewRef,
    fileInputRef,
    isFormValid,
    runAnalysis,
    runOptimization,
    handleRemoveKeyword,
    handleApplyCorrection,
    handlePdfImport,
    handleExportPdf,
    handleExportDocx,
  };
}
