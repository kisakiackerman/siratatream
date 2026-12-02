import { useState, useCallback, useMemo, useEffect, useRef, lazy, Suspense } from "react";
import { AnimatePresence } from "motion/react";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { ViewerProfileProvider, useViewerProfile } from "@/hooks/useViewerProfile";
import { ThemeProvider } from "@/hooks/useTheme";
import { MyListProvider } from "@/lib/useMyList";
import { CreatorCatalogProvider, useCreatorCatalog } from "@/hooks/useCreatorCatalog";
import { enrichCatalogWithYouTubeAPI } from "@/lib/youtubeApi";
import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import ContentRow from "@/components/ContentRow";
import ContinueWatchingRow from "@/components/ContinueWatchingRow";
import RecommendedRow from "@/components/RecommendedRow";
import PreferenceRow from "@/components/PreferenceRow";
import PlayerModal from "@/components/PlayerModal";
import MiniPlayer from "@/components/MiniPlayer";
import InfoModal from "@/components/InfoModal";
import ShortsRow from "@/components/ShortsRow";
import VideoTitleTooltip from "@/components/VideoTitleTooltip";
import IntroSplash from "@/components/IntroSplash";
import AnnouncementBanner from "@/components/AnnouncementBanner";
import DailyReminder from "@/components/DailyReminder";
import PrayerTimes from "@/components/PrayerTimes";
import ProfileSelector from "@/components/ProfileSelector";
import AppUpdateNotifier from "@/components/AppUpdateNotifier";
import { autonomousAIGuardian } from "@/lib/autonomousAIGuardian";
import { lazyWithRetry } from "@/lib/lazyWithRetry";
import { init3DEffects } from "@/lib/tilt3d";
import Scene3D from "@/components/3d/Scene3D";
import Card3D from "@/components/3d/Card3D";
import PageTransition from "@/components/3d/PageTransition";

// Core catalog pages imported directly to ensure immediate availability and prevent stale chunk errors
import CatalogPage from "@/components/CatalogPage";
import ShortsCatalogPage from "@/components/ShortsCatalogPage";

// Resilient dynamic lazy imports with automatic retry for heavy on-demand modals
const MyListModal = lazyWithRetry(() => import("@/components/MyListModal"));
const WatchHistoryModal = lazyWithRetry(() => import("@/components/WatchHistoryModal"));
const AccountSettingsModal = lazyWithRetry(() => import("@/components/AccountSettingsModal"));
const RandomPage = lazyWithRetry(() => import("@/components/RandomPage"));
const LegalModal = lazyWithRetry(() => import("@/components/LegalModal"));
const IslamicHubModal = lazyWithRetry(() => import("@/components/IslamicHubModal"));
const AIAssistantModal = lazyWithRetry(() => import("@/components/AIAssistantModal"));
const PersonalSpaceModal = lazyWithRetry(() => import("@/components/PersonalSpaceModal"));
const CreatorStudioModal = lazyWithRetry(() => import("@/components/CreatorStudioModal"));
const VideoSuggestionModal = lazyWithRetry(() => import("@/components/VideoSuggestionModal"));
const GoogleMapsExplorerModal = lazyWithRetry(() => import("@/components/GoogleMapsExplorerModal"));
const ShortsPage = lazyWithRetry(() => import("@/components/ShortsPage"));

import { type SettingsTab } from "@/components/AccountSettingsModal";
import { type HubTab } from "@/components/IslamicHubModal";
import { useCategoryNotifications } from "@/hooks/useCategoryNotifications";
import { OPEN_VIDEO_NOTIFICATION_EVENT } from "@/lib/categoryNotifications";
import { RECITERS_DATA } from "@/lib/reciterData";
import { getAllShortsItems } from "@/data/shortsCatalog";
import { parseSharedLinkFromSearch } from "@/lib/sharedLink";
import {
  db,
  doc,
  onSnapshot,
  handleFirestoreError,
  OperationType,
} from "@/lib/firebase";
import {
  getEnvPublicOrigin,
  getPublicOrigin,
  isUsingConfiguredCustomOrigin,
  isVercelHostname,
  normalizeDomainOrigin,
  redirectAllUsersToDomain,
  setLiveDomainRedirectOrigin,
} from "@/lib/publicSite";
import {
  catalog as defaultCatalog,
  getFeaturedContent,
  getContentByCategory,
  getContentByChannel,
  categories,
  type Category,
} from "@/data/catalog";
import {
  Loader2,
  Sparkles,
  Layers,
  Compass,
  BookOpen,
  CalendarDays,
  Clock3,
  Bookmark,
  Play,
  Wand2,
  MapPin,
  Mail,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  ShieldCheck,
  KeyRound,
  UserCheck,
  LogOut,
  Link2,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────
// Le scroll de toute l'app se fait DANS la carte encadrée
// (data-scroll-container), pas sur la fenêtre. Ce helper permet
// à n'importe quel bouton "revenir en haut" de cibler le bon
// élément, où qu'il soit dans l'arbre de composants.
// ─────────────────────────────────────────────────────────────
function scrollAppToTop() {
  const container = document.querySelector<HTMLElement>("[data-scroll-container]");
  if (container) {
    container.scrollTo({ top: 0, behavior: "smooth" });
  } else {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

function AuthScreen() {
  const {
    firebaseUser,
    isGuest,
    pendingSharedTarget,
    sharedLinkAuthRequired,
    enterInvitationMode,
    confirmCurrentAccountForSharedLink,
    switchAccountForSharedLink,
    signInWithGoogle,
    signInWithApple,
    signInWithEmail,
    resetPasswordWithEmail,
    openEmailSyncModal,
    loading,
    authActionLoading,
    authError,
    clearAuthError,
  } = useAuth();

  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [resetSuccess, setResetSuccess] = useState("");
  const emailInputRef = useRef<HTMLInputElement>(null);

  const handleEmailSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = emailInput.trim();
    if (!clean || !clean.includes("@") || !clean.includes(".")) {
      setEmailError("Veuillez saisir une adresse email valide (ex: contact@exemple.com)");
      return;
    }

    if (!passwordInput || passwordInput.length < 6) {
      setEmailError("Le mot de passe ou l'adresse email est incorrect, ou le compte n'est pas encore enregistré dans Google.");
      return;
    }

    setEmailError("");
    setResetSuccess("");
    setEmailLoading(true);
    try {
      await signInWithEmail(
        clean,
        passwordInput,
        authMode === "signup"
      );
    } catch (err: any) {
      setEmailError("Le mot de passe ou l'adresse email est incorrect, ou le compte n'est pas encore enregistré dans Google.");
    } finally {
      setEmailLoading(false);
    }
  };

  const handleResetPassword = async () => {
    const clean = emailInput.trim();
    if (!clean || !clean.includes("@") || !clean.includes(".")) {
      setEmailError("Veuillez saisir votre adresse email pour recevoir le lien de réinitialisation.");
      return;
    }
    setEmailLoading(true);
    setEmailError("");
    setResetSuccess("");
    try {
      await resetPasswordWithEmail(clean);
      setResetSuccess("Un email de réinitialisation a été envoyé à votre adresse.");
    } catch (err: any) {
      setEmailError(err?.message || "Erreur lors de l'envoi de l'email de réinitialisation.");
    } finally {
      setEmailLoading(false);
    }
  };

  return (
    <div
      className="min-h-[100dvh] bg-[#070b09] flex flex-col items-center justify-center px-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))] pt-[max(1.75rem,env(safe-area-inset-top,0px))] pb-[max(1.75rem,env(safe-area-inset-bottom,0px))] relative overflow-y-auto overflow-x-hidden"
      style={{ perspective: "1200px" }}
    >
      {/* Three.js 3D Floating Golden Lanterns & Nocturnal Sky */}
      <Scene3D className="opacity-90" />

      {/* Subtle depth lighting */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[600px] bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 right-10 w-[400px] h-[400px] bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

      <div
        className="relative z-10 my-auto max-w-lg w-full text-center space-y-7 liquid-glass-card p-5 sm:p-9 rounded-3xl border border-amber-400/30 backdrop-blur-2xl shadow-[0_24px_60px_rgba(0,0,0,0.85),0_0_36px_rgba(245,158,11,0.18),inset_0_1.5px_1px_rgba(255,255,255,0.35),inset_0_-2px_4px_rgba(0,0,0,0.4)]"
        style={{ transformStyle: "preserve-3d" }}
      >
        {/* 3D Embossed Logo */}
        <div
          className="flex items-center justify-center gap-2.5 transition-transform duration-300 hover:scale-105"
          style={{ transform: "translateZ(24px)", transformStyle: "preserve-3d" }}
        >
          <div className="flex items-center gap-1.5 p-2 rounded-2xl bg-zinc-900/60 border border-amber-400/40 shadow-[0_8px_20px_rgba(0,0,0,0.6),inset_0_1px_1px_rgba(251,191,36,0.5)]">
            <div className="w-2.5 h-9 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 rounded-sm shadow-[0_0_12px_rgba(251,191,36,0.7)]" />
            <div className="w-2 h-6 bg-gradient-to-b from-emerald-300 to-emerald-600 rounded-sm shadow-[0_0_8px_rgba(52,211,153,0.5)]" />
            <div className="w-2.5 h-10 bg-gradient-to-b from-white via-zinc-200 to-zinc-400 rounded-sm shadow-[0_0_8px_rgba(255,255,255,0.4)]" />
          </div>
          <span
            className="text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-white to-emerald-200 font-black text-3xl tracking-tight ml-1"
            style={{
              textShadow: "0 2px 8px rgba(0,0,0,0.8), 0 0 20px rgba(245,158,11,0.4)",
              letterSpacing: "-0.02em",
            }}
          >
            SiratStream
          </span>
        </div>

        <div className="space-y-1.5" style={{ transform: "translateZ(14px)" }}>
          <h1 className="text-2xl font-bold text-white tracking-tight drop-shadow-md">
            Plateforme Streaming &amp; Connaissance
          </h1>
          <p className="text-zinc-300 text-sm leading-relaxed">
            Récits des Prophètes, miracles, compagnons et espace personnel synchronisé.
          </p>
        </div>

        {/* Shared Link Immediate Authentication Gate */}
        {pendingSharedTarget && sharedLinkAuthRequired && (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/35 text-left space-y-3 shadow-lg">
            <div className="flex items-start gap-2.5">
              <div className="p-2 rounded-xl bg-amber-400/20 border border-amber-300/30 text-amber-300 flex-shrink-0">
                <Link2 size={16} />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold text-amber-200">
                  Lien partagé — Authentification requise
                </p>
                <p className="text-[11px] text-zinc-300 leading-relaxed">
                  Pour protéger votre compte et ceux des autres utilisateurs, chaque accès par lien partagé demande de vous authentifier avec votre propre compte. Si vous ne pouvez pas vous authentifier, utilisez le <span className="text-emerald-300 font-semibold">Mode d&apos;invitation</span> isolé.
                </p>
              </div>
            </div>

            {firebaseUser && !isGuest ? (
              <div className="pt-1 space-y-2 border-t border-amber-400/20">
                <p className="text-[11px] text-zinc-300">
                  Session détectée sur cet appareil :{" "}
                  <span className="font-semibold text-white">
                    {firebaseUser.email || firebaseUser.displayName || "Compte connecté"}
                  </span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={confirmCurrentAccountForSharedLink}
                    disabled={loading}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-zinc-950 font-bold text-xs transition-all shadow-md active:scale-95 disabled:opacity-50"
                  >
                    <UserCheck size={14} />
                    <span>C&apos;est mon compte, ouvrir</span>
                  </button>
                  <button
                    type="button"
                    onClick={switchAccountForSharedLink}
                    disabled={loading}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 font-semibold text-xs transition-all active:scale-95 disabled:opacity-50"
                  >
                    <LogOut size={14} />
                    <span>Changer de compte</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => enterInvitationMode()}
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border border-emerald-400/30 font-semibold text-xs transition-all active:scale-95 disabled:opacity-50"
                >
                  <Sparkles size={14} />
                  <span>Ne pas utiliser ce compte · Mode d&apos;invitation</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => enterInvitationMode()}
                disabled={loading || emailLoading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-emerald-400/20 hover:bg-emerald-400/30 text-emerald-200 border border-emerald-300/40 font-bold text-xs transition-all active:scale-95 disabled:opacity-50"
              >
                <Sparkles size={14} />
                <span>Je ne peux pas m&apos;authentifier · Mode d&apos;invitation</span>
              </button>
            )}
          </div>
        )}

        {authError && (
          <div className="p-3.5 rounded-2xl bg-red-950/70 border border-red-500/45 text-red-100 text-xs text-left flex items-start justify-between gap-3 animate-fadeIn shadow-lg">
            <div className="flex-1 space-y-2">
              <p className="leading-relaxed">{authError}</p>
              {typeof window !== "undefined" &&
                window.self !== window.top &&
                (authError.includes("nouvel onglet") ||
                  authError.includes("pop-up") ||
                  authError.includes("aperçu")) && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-black font-bold text-[11px] hover:bg-zinc-200 transition-colors"
                  >
                    Ouvrir dans un nouvel onglet
                  </a>
                )}
            </div>
            <button
              onClick={clearAuthError}
              className="text-red-400 hover:text-white text-xs px-2 py-1 rounded-lg bg-red-900/30 flex-shrink-0 transition-colors"
              title="Fermer"
            >
              ✕
            </button>
          </div>
        )}

        <div className="space-y-4 pt-1" style={{ transformStyle: "preserve-3d" }}>
          {/* Les 4 options d'accès rapides : Mode d'invitation, Email, Google, Apple avec profondeur 3D */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {/* 1. Mode d'invitation (Session isolée) */}
            <button
              onClick={() => enterInvitationMode()}
              disabled={loading || authActionLoading || emailLoading}
              className="flex flex-col items-center justify-center gap-1 py-3 px-2 rounded-2xl bg-gradient-to-b from-emerald-300 to-emerald-500 hover:from-emerald-200 hover:to-emerald-400 text-zinc-950 font-bold transition-all shadow-[0_6px_16px_rgba(16,185,129,0.4),inset_0_1.5px_1px_rgba(255,255,255,0.6)] hover:-translate-y-1 hover:shadow-[0_12px_24px_rgba(16,185,129,0.5)] active:translate-y-0.5 active:scale-95 disabled:opacity-50 text-center cursor-pointer"
              title="Accéder sans compte en Mode d'invitation isolé"
            >
              <div className="flex items-center gap-1">
                <Sparkles size={14} className="text-zinc-950 flex-shrink-0" />
                <span className="font-extrabold text-[11px] leading-tight">Invitation</span>
              </div>
              <span className="text-[10px] text-zinc-900 font-semibold opacity-90">Mode invité</span>
            </button>

            {/* 2. Par Email */}
            <button
              onClick={() => {
                if (emailInputRef.current) {
                  emailInputRef.current.focus();
                } else {
                  openEmailSyncModal();
                }
              }}
              disabled={loading || authActionLoading || emailLoading}
              className="flex flex-col items-center justify-center gap-1 py-3 px-2 rounded-2xl bg-emerald-400/20 hover:bg-emerald-400/30 border border-emerald-300/40 text-emerald-200 font-bold transition-all backdrop-blur-xl shadow-[0_6px_16px_rgba(0,0,0,0.4),inset_0_1px_1px_rgba(167,243,208,0.35)] hover:-translate-y-1 hover:border-emerald-300/60 hover:shadow-[0_12px_24px_rgba(16,185,129,0.3)] active:translate-y-0.5 active:scale-95 disabled:opacity-50 text-center cursor-pointer"
              title="Entrer avec votre adresse email"
            >
              <div className="flex items-center gap-1">
                <Mail size={15} className="text-emerald-300 flex-shrink-0" />
                <span className="font-extrabold text-xs">Email</span>
              </div>
              <span className="text-[10px] text-emerald-300/90 font-semibold">Par mail</span>
            </button>

            {/* 3. Connexion Google - Élevé avec relief 3D au survol */}
            <button
              onClick={() => signInWithGoogle()}
              disabled={loading || authActionLoading || emailLoading}
              className="flex flex-col items-center justify-center gap-1 py-3 px-2 rounded-2xl bg-white hover:bg-zinc-50 text-black font-bold transition-all shadow-[0_8px_20px_rgba(0,0,0,0.5),inset_0_1.5px_1px_rgba(255,255,255,0.9),0_0_12px_rgba(255,255,255,0.2)] hover:-translate-y-1.5 hover:shadow-[0_16px_32px_rgba(0,0,0,0.65),0_0_20px_rgba(251,191,36,0.35)] active:translate-y-0.5 active:scale-95 disabled:opacity-60 text-center cursor-pointer border border-white/40"
              title="Connexion avec votre compte Google"
              style={{ transformStyle: "preserve-3d" }}
            >
              <div className="flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span className="font-extrabold text-xs tracking-tight">Google</span>
              </div>
              <span className="text-[10px] text-zinc-600 font-semibold">Connexion</span>
            </button>

            {/* 4. Synchronisation Apple */}
            <button
              onClick={() => signInWithApple()}
              disabled={loading || authActionLoading || emailLoading}
              className="flex flex-col items-center justify-center gap-1 py-3 px-2 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/25 text-white font-bold transition-all backdrop-blur-xl shadow-[0_6px_16px_rgba(0,0,0,0.4),inset_0_1px_1px_rgba(255,255,255,0.25)] hover:-translate-y-1 hover:shadow-[0_12px_24px_rgba(0,0,0,0.5)] active:translate-y-0.5 active:scale-95 disabled:opacity-50 text-center cursor-pointer"
              title="Synchronisation avec votre identifiant Apple / iCloud"
            >
              <div className="flex items-center gap-1">
                <svg className="w-3.5 h-3.5 flex-shrink-0 fill-current text-white" viewBox="0 0 170 170">
                  <path d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.19-2.12-9.97-3.17-14.34-3.17-4.58 0-9.49 1.05-14.75 3.17-5.26 2.13-9.5 3.24-12.74 3.35-4.35.13-9.16-1.9-14.42-6.08-3.69-3.04-7.68-7.83-11.97-14.35-6.19-9.35-11.04-19.98-14.56-31.9-3.52-11.92-5.28-23.32-5.28-34.2 0-14.35 3.65-26.2 10.96-35.54 7.3-9.35 16.5-14.12 27.59-14.33 4.9 0 10.37 1.25 16.42 3.75 6.04 2.5 10.14 3.79 12.3 3.87 1.63 0 5.92-1.4 12.87-4.22 6.96-2.82 12.92-4.04 17.89-3.66 13.39.87 23.95 5.56 31.67 14.07-11.75 7.18-17.51 16.97-17.29 29.38.22 9.79 4.02 18.06 11.4 24.81 7.39 6.74 16.14 10.45 26.27 11.1-2.28 7.07-5.1 13.92-8.45 20.54zm-28.76-105.7c0 7.39-2.72 14.46-8.15 21.22-5.44 6.75-12.18 10.77-20.24 12.04-.22-1.09-.33-2.18-.33-3.26 0-7.18 2.94-14.36 8.81-21.54 5.87-7.18 12.78-11.2 20.73-12.06.11 1.2.18 2.4.18 3.6z" />
                </svg>
                <span className="font-extrabold text-xs">Apple</span>
              </div>
              <span className="text-[10px] text-zinc-300 font-semibold">iCloud</span>
            </button>
          </div>

          {/* Formulaire direct d'entrée et enregistrement dans Google avec mot de passe */}
          <div className="pt-2 text-left space-y-3">
            <div className="relative flex items-center justify-center my-1.5">
              <div className="border-t border-emerald-300/15 w-full"></div>
              <span className="bg-zinc-950 px-2.5 text-[11px] font-medium text-zinc-400 whitespace-nowrap">
                ou entrer avec email &amp; mot de passe
              </span>
              <div className="border-t border-emerald-300/15 w-full"></div>
            </div>

            {/* Mode selector: Connexion vs Créer un compte */}
            <div className="grid grid-cols-2 p-1 bg-black/40 rounded-2xl border border-emerald-300/20">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("signin");
                  setEmailError("");
                  setResetSuccess("");
                }}
                className={`py-2 text-xs font-semibold rounded-xl transition-all ${
                  authMode === "signin"
                    ? "bg-emerald-400/25 text-white border border-emerald-300/40 shadow-sm"
                    : "text-zinc-400 hover:text-emerald-200"
                }`}
              >
                Connexion
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("signup");
                  setEmailError("");
                  setResetSuccess("");
                }}
                className={`py-2 text-xs font-semibold rounded-xl transition-all ${
                  authMode === "signup"
                    ? "bg-emerald-400/25 text-white border border-emerald-300/40 shadow-sm"
                    : "text-zinc-400 hover:text-emerald-200"
                }`}
              >
                Créer un compte
              </button>
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-2.5">
              {/* Champ Email */}
              <div className="space-y-1">
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
                    <Mail size={16} />
                  </div>
                  <input
                    ref={emailInputRef}
                    type="email"
                    value={emailInput}
                    onChange={(e) => {
                      setEmailInput(e.target.value);
                      if (emailError) setEmailError("");
                    }}
                    placeholder="nom@exemple.com"
                    className="w-full bg-emerald-400/10 border border-emerald-300/30 rounded-2xl pl-10 pr-4 py-2.5 text-white text-sm placeholder-zinc-500 focus:outline-none focus:border-emerald-300/60 focus:ring-1 focus:ring-emerald-300/40 transition-all"
                  />
                </div>
              </div>

              {/* Champ Mot de passe */}
              <div className="space-y-1">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] text-emerald-200/80 font-medium">
                    {authMode === "signup" ? "Mot de passe (min. 6 caractères)" : "Mot de passe"}
                  </span>
                  {authMode === "signin" && (
                    <button
                      type="button"
                      onClick={handleResetPassword}
                      className="text-[11px] text-emerald-300/80 hover:text-emerald-200 underline transition-colors"
                    >
                      Mot de passe oublié ?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
                    <Lock size={16} />
                  </div>
                  <input
                    type={showPassword ? "text" : "password"}
                    value={passwordInput}
                    onChange={(e) => {
                      setPasswordInput(e.target.value);
                      if (emailError) setEmailError("");
                    }}
                    placeholder={authMode === "signup" ? "Créez un mot de passe sécurisé" : "Votre mot de passe"}
                    className="w-full bg-emerald-400/10 border border-emerald-300/30 rounded-2xl pl-10 pr-10 py-2.5 text-white text-sm placeholder-zinc-500 focus:outline-none focus:border-emerald-300/60 focus:ring-1 focus:ring-emerald-300/40 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-emerald-300 transition-colors p-1"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {/* Message de succès (ex: réinitialisation envoyée) */}
              {resetSuccess && (
                <div className="p-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-emerald-400 flex-shrink-0" />
                  <span>{resetSuccess}</span>
                </div>
              )}

              {/* Message d'erreur */}
              {emailError && (
                <p className="text-xs text-red-400 font-medium px-1">
                  {emailError}
                </p>
              )}

              {/* Bouton de validation */}
              <button
                type="submit"
                disabled={loading || emailLoading || !emailInput.trim()}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-emerald-400 hover:bg-emerald-300 text-zinc-950 font-bold text-xs transition-all shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_4px_12px_rgba(16,185,129,0.35)] active:scale-95 disabled:opacity-50"
              >
                {emailLoading ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Traitement...</span>
                  </>
                ) : (
                  <>
                    <KeyRound size={15} />
                    <span>
                      {authMode === "signup"
                        ? "Enregistrer mon compte Google"
                        : "Se connecter avec mot de passe"}
                    </span>
                  </>
                )}
              </button>
            </form>

            <div className="flex items-center gap-2 text-[10px] text-emerald-300/80 justify-center pt-1">
              <ShieldCheck size={13} className="text-emerald-400" />
              <span>Compte et mot de passe enregistrés dans Google avec Firebase</span>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-emerald-300/15 text-xs text-zinc-400">
          Sauvegarde automatique de vos favoris et historique · 100% gratuit
        </div>
      </div>
    </div>
  );
}

function MainStreamingApp() {
  const { activeProfile, switchProfile } = useViewerProfile();
  const { isCreator, pendingSharedTarget, clearPendingSharedTarget } = useAuth();
  const { catalog, customItems } = useCreatorCatalog();

  const [currentCategoryTab, setCurrentCategoryTab] = useState<string>("all");

  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playerStartTime, setPlayerStartTime] = useState<number | undefined>(undefined);
  const [playerAudioMode, setPlayerAudioMode] = useState<boolean>(false);
  const [minimizedItem, setMinimizedItem] = useState<{ id: string; time: number; mode: "video" | "audio" } | null>(null);
  const [infoId, setInfoId] = useState<string | null>(null);
  const [showPersonalSpace, setShowPersonalSpace] = useState(false);
  const [showCreatorStudio, setShowCreatorStudio] = useState(false);
  const [showMyList, setShowMyList] = useState(false);
  const [showWatchHistory, setShowWatchHistory] = useState(false);
  const [showAccountSettings, setShowAccountSettings] = useState(false);
  const [accountSettingsTab, setAccountSettingsTab] = useState<SettingsTab>("account");
  const [showCatalog, setShowCatalog] = useState(false);
  const [showRandomPage, setShowRandomPage] = useState(false);
  const [catalogInitialCategories, setCatalogInitialCategories] = useState<Category[] | undefined>(undefined);
  const [showAIAssistant, setShowAIAssistant] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showGoogleMaps, setShowGoogleMaps] = useState(false);
  const [showShorts, setShowShorts] = useState(false);
  const [showShortsCatalog, setShowShortsCatalog] = useState(false);
  const [initialShortId, setInitialShortId] = useState<string | undefined>(undefined);

  // Configuration: Shorts désactivé par défaut suite à la demande de l'utilisateur
  const [shortsEnabled, setShortsEnabled] = useState<boolean>(() => {
    return localStorage.getItem("sirat_shorts_enabled") === "true";
  });

  useEffect(() => {
    const handleShortsToggle = () => {
      setShortsEnabled(localStorage.getItem("sirat_shorts_enabled") === "true");
    };
    window.addEventListener("shorts_enabled_changed", handleShortsToggle);
    return () => window.removeEventListener("shorts_enabled_changed", handleShortsToggle);
  }, []);
  const [legalModal, setLegalModal] = useState<"privacy" | "terms" | null>(null);

  const [islamicHubTab, setIslamicHubTab] = useState<HubTab | null>(null);

  useEffect(() => {
    enrichCatalogWithYouTubeAPI(catalog).catch(() => {});
  }, [catalog]);

  useEffect(() => {
    if (currentCategoryTab === "all") {
      document.title = "SiratStream – Streaming Musulman, Coran & Récits";
    } else if (currentCategoryTab === "savants-sunnah") {
      document.title = "Les Savants de la Sunnah – SiratStream";
    } else if (currentCategoryTab === "creators") {
      document.title = "Créateurs & Lieux Saints – SiratStream";
    } else {
      document.title = `${currentCategoryTab} – SiratStream`;
    }
  }, [currentCategoryTab]);

  const handlePlay = useCallback((id: string, startSec?: number, audioMode = false) => {
    setInfoId(null);
    setMinimizedItem(null);
    setPlayerStartTime(startSec);
    setPlayerAudioMode(audioMode);
    setPlayingId(id);
  }, []);

  // Background watcher for favorite category publications
  useCategoryNotifications(handlePlay);

  // Open shared content directly once authentication or Mode d'invitation succeeds
  useEffect(() => {
    if (!pendingSharedTarget) return;
    if (pendingSharedTarget.type === "short" && pendingSharedTarget.id) {
      setInitialShortId(pendingSharedTarget.id);
      setShowShorts(true);
      clearPendingSharedTarget();
      return;
    }
    if (pendingSharedTarget.type === "video" && pendingSharedTarget.id) {
      const targetVideo = catalog.find((c) => c.id === pendingSharedTarget.id);
      if (targetVideo) {
        handlePlay(targetVideo.id);
        clearPendingSharedTarget();
        return;
      }
      const targetShort = getAllShortsItems().find((s) => s.id === pendingSharedTarget.id);
      if (targetShort) {
        setInitialShortId(targetShort.id);
        setShowShorts(true);
        clearPendingSharedTarget();
        return;
      }
      if (catalog.length > 0) {
        clearPendingSharedTarget();
      }
      return;
    }
    if (pendingSharedTarget.type === "app") {
      clearPendingSharedTarget();
    }
  }, [pendingSharedTarget, catalog, handlePlay, clearPendingSharedTarget]);

  // Listen for clicks on local browser notifications to automatically launch playback
  useEffect(() => {
    const handleNotificationClick = (e: Event) => {
      const custom = e as CustomEvent;
      if (custom.detail?.id) {
        handlePlay(custom.detail.id);
      }
    };
    window.addEventListener(OPEN_VIDEO_NOTIFICATION_EVENT, handleNotificationClick);
    return () => {
      window.removeEventListener(OPEN_VIDEO_NOTIFICATION_EVENT, handleNotificationClick);
    };
  }, [handlePlay]);

  // Initialisation globale des effets de perspective et tilt 3D sur l'ensemble des interfaces
  useEffect(() => {
    return init3DEffects();
  }, []);

  const handleInfo = useCallback((id: string) => {
    setInfoId(id);
  }, []);

  const handleClosePlayer = useCallback(() => {
    setPlayingId(null);
    setPlayerStartTime(undefined);
    setPlayerAudioMode(false);
    setMinimizedItem(null);
  }, []);

  const handleMinimizePlayer = useCallback((currentTime?: number, mode: "video" | "audio" = "video") => {
    if (playingId) {
      setMinimizedItem({ id: playingId, time: currentTime || 0, mode });
    }
    setPlayingId(null);
    setPlayerStartTime(undefined);
    setPlayerAudioMode(false);
  }, [playingId]);

  const handleExpandMiniPlayer = useCallback((currentTime?: number, mode: "video" | "audio" = "video") => {
    if (minimizedItem) {
      setPlayerStartTime(currentTime !== undefined ? currentTime : minimizedItem.time);
      setPlayerAudioMode(mode === "audio");
      setPlayingId(minimizedItem.id);
      setMinimizedItem(null);
    }
  }, [minimizedItem]);

  const handleCloseMiniPlayer = useCallback(() => {
    setMinimizedItem(null);
  }, []);

  const handleCloseInfo = useCallback(() => {
    setInfoId(null);
  }, []);

  const openHubWithTab = useCallback((tab: HubTab = "prayer") => {
    setIslamicHubTab(tab);
  }, []);

  const isKid = activeProfile?.is_kid;
  const filteredCatalog = useMemo(() => {
    if (!isKid) return catalog;
    return catalog.filter((c) => !c.categories.includes("Eschatologie"));
  }, [isKid, catalog]);

  const playingItem = useMemo(() => (playingId ? catalog.find((c) => c.id === playingId) : null), [playingId, catalog]);
  const miniItem = useMemo(() => (minimizedItem ? catalog.find((c) => c.id === minimizedItem.id) : null), [minimizedItem, catalog]);
  const infoItem = useMemo(() => (infoId ? catalog.find((c) => c.id === infoId) : null), [infoId, catalog]);

  // Memoized category slices to avoid recalculating during user scrolls or tab switches
  const quranItems = useMemo(() => getContentByCategory("Coran"), [catalog]);
  const prophetsItems = useMemo(() => getContentByCategory("Prophètes"), [catalog]);
  const eschatologyItems = useMemo(() => getContentByCategory("Eschatologie"), [catalog]);
  const miraclesItems = useMemo(() => getContentByCategory("Miracles du Coran"), [catalog]);
  const savantsSunnahItems = useMemo(
    () => catalog.filter((c) => c.channel === "Les Savants de la Sunnah"),
    [catalog]
  );

  return (
    <div className="fixed inset-0 w-screen h-[100dvh] overflow-hidden bg-zinc-950 text-white selection:bg-white selection:text-black">
      {/* Fond d'ambiance derrière le cadre — masqué maintenant que la carte occupe tout l'écran */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(120% 90% at 50% -10%, #232323 0%, #050505 55%), radial-gradient(70% 60% at 85% 100%, rgba(255,255,255,0.05) 0%, transparent 70%)",
        }}
      />

      {/* ── CADRE PRINCIPAL — toute l'app en plein écran, sans marge ── */}
      <div
        data-scroll-container
        className="absolute inset-0 bg-zinc-950 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {/* Creator Global Announcement Banner */}
        <AnnouncementBanner
          onPlayContent={(item) => handlePlay(item.id)}
          onOpenCreatorStudio={() => setShowCreatorStudio(true)}
        />

        {/* Navbar with unified hub launcher & catalog selector */}
        <Navbar
          isCatalogOpen={showCatalog}
          currentCategoryTab={currentCategoryTab}
          onSelectCategoryTab={setCurrentCategoryTab}
          onSelectContent={handleInfo}
          onOpenCreatorStudio={() => setShowCreatorStudio(true)}
          onOpenPersonalSpace={() => setShowPersonalSpace(true)}
          onOpenMyList={() => setShowMyList(true)}
          onOpenWatchHistory={() => setShowWatchHistory(true)}
          onOpenAccountSettings={(tab) => {
            setAccountSettingsTab(tab || "account");
            setShowAccountSettings(true);
          }}
          onSwitchProfile={switchProfile}
          onOpenCatalog={() => {
            setCatalogInitialCategories(undefined);
            setShowCatalog(true);
          }}
          onOpenRandom={() => setShowRandomPage(true)}
          onOpenIslamicHub={() => openHubWithTab("prayer")}
          onOpenAIAssistant={() => setShowAIAssistant(true)}
          onOpenSuggestions={() => setShowSuggestions(true)}
          onOpenGoogleMaps={() => setShowGoogleMaps(true)}
          onOpenShorts={
            shortsEnabled
              ? () => {
                  setInitialShortId(undefined);
                  setShowShorts(true);
                }
              : undefined
          }
          onOpenShortsCatalog={
            shortsEnabled ? () => setShowShortsCatalog(true) : undefined
          }
        />

        {/* Hero Banner */}
        <Hero
          onPlay={handlePlay}
          onInfo={handleInfo}
          onOpenAI={() => setShowAIAssistant(true)}
          categoryTab={currentCategoryTab}
        />

        {/* Main content body */}
        <main className="relative z-10 -mt-6 sm:-mt-10 space-y-6 pb-20">
          {/* VIEW 1: GLOBAL OVERVIEW (ALL) */}
          {currentCategoryTab === "all" && (
            <div className="space-y-4">
              {/* Quick spiritual bar */}
              <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-12">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <DailyReminder compact onOpenModal={() => openHubWithTab("reminder")} />
                  <PrayerTimes compact onClose={() => {}} />
                </div>
              </div>

              {/* Continue watching */}
              <ContinueWatchingRow onPlay={handlePlay} />

              {/* ⚡ Shorts & Formats Courts Vertical Shelf (Désactivé par défaut) */}
              {shortsEnabled && (
                <ShortsRow
                  onOpenShorts={(id) => {
                    setInitialShortId(id);
                    setShowShorts(true);
                  }}
                  onOpenCatalog={() => setShowShortsCatalog(true)}
                />
              )}

              {/* Custom Creator Content Row if available */}
              {customItems.length > 0 && (
                <ContentRow
                  label="✨ Ajouts Exclusifs & Nouvelles Publications du Créateur"
                  items={customItems}
                  onPlay={handlePlay}
                  onInfo={handleInfo}
                  limit={12}
                />
              )}

              {/* Smart personalized recommendations */}
              <RecommendedRow onPlay={handlePlay} onInfo={handleInfo} />

              {/* Preference Row based on active profile setup */}
              <PreferenceRow onPlay={handlePlay} onInfo={handleInfo} />

              {/* Featured Selection: Les Savants de la Sunnah */}
              <ContentRow
                label="💎 Les Savants de la Sunnah (Extraits, Fatwas & Sagesses)"
                items={savantsSunnahItems}
                onPlay={handlePlay}
                onInfo={handleInfo}
                limit={14}
              />

              {/* Featured Selection: Coran & Récitations */}
              <ContentRow
                label="📖 Le Noble Coran : Récitations, Prières & Enseignements"
                items={quranItems}
                onPlay={handlePlay}
                onInfo={handleInfo}
                limit={8}
              />

              {/* Featured Selection: Prophètes */}
              <ContentRow
                label="Récits des Prophètes (Sélection majeure)"
                items={prophetsItems}
                onPlay={handlePlay}
                onInfo={handleInfo}
                limit={8}
              />

              {/* Featured Selection: Eschatologie */}
              {!isKid && (
                <ContentRow
                  label="Eschatologie & Fin des Temps"
                  items={eschatologyItems}
                  onPlay={handlePlay}
                  onInfo={handleInfo}
                  limit={8}
                />
              )}

              {/* Featured Selection: Miracles */}
              <ContentRow
                label="Miracles du Coran & Sciences"
                items={miraclesItems}
                onPlay={handlePlay}
                onInfo={handleInfo}
                limit={8}
              />
            </div>
          )}

          {/* VIEW 2: CATEGORY CATALOGUE */}
          {currentCategoryTab !== "all" && currentCategoryTab !== "creators" && currentCategoryTab !== "savants-sunnah" && (
            <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-12 space-y-8">
              <div className="border-b border-zinc-800/80 pb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                    <span>Catalogue : {currentCategoryTab}</span>
                    {currentCategoryTab === "Coran" && (
                      <span className="text-xs bg-zinc-800 text-zinc-300 font-semibold px-2.5 py-0.5 rounded-full border border-zinc-700">
                        Récitations, Prières & Enseignements
                      </span>
                    )}
                  </h2>
                  <p className="text-zinc-400 text-sm mt-1">
                    {currentCategoryTab === "Coran"
                      ? "Récitations des grands imams, prières de La Mecque et Médine, exégèses et sagesses du Noble Coran."
                      : "Tous les épisodes et récits classés sous cette thématique"}
                  </p>
                </div>
                <button
                  onClick={() => setCurrentCategoryTab("all")}
                  className="text-xs text-zinc-400 hover:text-white bg-zinc-900 px-3 py-1.5 rounded-lg border border-zinc-800"
                >
                  ← Revenir à l'accueil
                </button>
              </div>

              {currentCategoryTab === "Coran" ? (
                <div className="space-y-8">
                  {/* Visual Reciter Showcase Gallery */}
                  <div className="bg-zinc-900/60 p-5 sm:p-6 rounded-2xl border border-zinc-800/80 shadow-xl">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-white font-bold text-lg flex items-center gap-2">
                          <span>🎙️ Les Grands Récitateurs & Imams des Haramain</span>
                        </h3>
                        <p className="text-zinc-400 text-xs mt-0.5">
                          Portraits des voix historiques de La Mecque et Médine (1980 - 2000)
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-3">
                      {Object.values(RECITERS_DATA).map((reciter) => (
                        <div
                          key={reciter.id}
                          className="group flex flex-col items-center text-center p-3 rounded-xl bg-zinc-950/70 hover:bg-zinc-800/90 border border-zinc-800/80 hover:border-zinc-600/60 transition-all duration-300 shadow"
                        >
                          <div className="relative mb-2">
                            <img
                              src={reciter.photoUrl}
                              alt={reciter.name}
                              className="w-16 h-16 sm:w-18 sm:h-18 rounded-full object-cover border-2 border-white/30 group-hover:border-white/60 group-hover:scale-105 transition-all shadow-md"
                            />
                            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 bg-white text-black text-[9px] font-black px-1.5 py-0.2 rounded-full uppercase">
                              Imam
                            </span>
                          </div>
                          <h4 className="text-white font-bold text-xs line-clamp-1 group-hover:text-zinc-300 transition-colors">
                            {reciter.name.replace("Sheikh ", "")}
                          </h4>
                          <p className="text-zinc-400 text-[10px] font-semibold mt-0.5">
                            {reciter.years}
                          </p>
                          <p className="text-zinc-500 text-[9px] line-clamp-1 mt-0.5">
                            {reciter.mosque.includes("Mecque") ? "Makkah" : "Madinah"}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <ContentRow
                    label="✨ Les Récitations Légendaires du Sheikh Ali Jaber (رحمه الله)"
                    items={getContentByCategory("Coran").filter((item) =>
                      item.title.toLowerCase().includes("ali jaber")
                    )}
                    onPlay={handlePlay}
                    onInfo={handleInfo}
                  />
                  <ContentRow
                    label="🕋 Tarawih de La Mecque — Sheikh Sudais & Sheikh Shuraim (Années 90)"
                    items={getContentByCategory("Coran").filter(
                      (item) =>
                        item.title.toLowerCase().includes("sudais") ||
                        item.title.toLowerCase().includes("shuraim")
                    )}
                    onPlay={handlePlay}
                    onInfo={handleInfo}
                  />
                  <ContentRow
                    label="🕌 Tarawih de Médine — Sheikh Muhammad Ayyub (رحمه الله)"
                    items={getContentByCategory("Coran").filter((item) =>
                      item.title.toLowerCase().includes("ayyub")
                    )}
                    onPlay={handlePlay}
                    onInfo={handleInfo}
                  />
                  <ContentRow
                    label="📜 Clôtures du Coran (Khatm) & Grands Imams (Al-Khulaifi, Al-Hudhaify)"
                    items={getContentByCategory("Coran").filter(
                      (item) =>
                        item.title.toLowerCase().includes("khulaifi") ||
                        item.title.toLowerCase().includes("hudhaify") ||
                        item.title.toLowerCase().includes("khatm") ||
                        item.title.toLowerCase().includes("juhany")
                    )}
                    onPlay={handlePlay}
                    onInfo={handleInfo}
                  />
                  <ContentRow
                    label="Tous les Enregistrements du Catalogue Coran (1980 - 2000)"
                    items={getContentByCategory("Coran")}
                    onPlay={handlePlay}
                    onInfo={handleInfo}
                  />
                </div>
              ) : (
                <div className="space-y-8">
                  {/* Nouveautés & Sélections de la catégorie */}
                  {getContentByCategory(currentCategoryTab as Category).some((item) => item.isNew) && (
                    <ContentRow
                      label={`🔥 Nouveautés & Épisodes Récents — ${currentCategoryTab}`}
                      items={getContentByCategory(currentCategoryTab as Category).filter((item) => item.isNew)}
                      onPlay={handlePlay}
                      onInfo={handleInfo}
                    />
                  )}

                  {/* Ligne principale */}
                  <ContentRow
                    label={`Sélection Recommandée — ${currentCategoryTab}`}
                    items={getContentByCategory(currentCategoryTab as Category)}
                    onPlay={handlePlay}
                    onInfo={handleInfo}
                  />

                  {/* Grille complète de tous les épisodes de la catégorie */}
                  <div className="bg-zinc-900/40 p-4 sm:p-6 rounded-2xl border border-zinc-800/80">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-white font-bold text-base sm:text-lg">
                          Tous les Épisodes de la Catégorie ({getContentByCategory(currentCategoryTab as Category).length})
                        </h3>
                        <p className="text-zinc-400 text-xs mt-0.5">
                          Parcourez l'ensemble des récits et vidéos disponibles pour cette thématique
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
                      {getContentByCategory(currentCategoryTab as Category).map((item) => (
                        <div
                          key={item.id}
                          onClick={() => handleInfo(item.id)}
                          className="video-thumb-interactive group bg-zinc-950/80 hover:bg-zinc-800/90 border border-zinc-800/80 rounded-xl cursor-pointer flex flex-col shadow relative"
                        >
                          <div className="relative aspect-video w-full overflow-hidden rounded-t-xl bg-zinc-900">
                            <img
                              src={item.image}
                              alt={item.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              onError={(e) => {
                                const img = e.target as HTMLImageElement;
                                if (!img.src.includes("hqdefault")) {
                                  img.src = `https://i.ytimg.com/vi/${item.youtubeId}/hqdefault.jpg`;
                                }
                              }}
                            />
                            {item.isNew && (
                              <span className="absolute top-2 left-2 bg-red-600 text-white text-[9px] font-black px-1.5 py-0.2 rounded shadow uppercase tracking-wider">
                                NEW
                              </span>
                            )}
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handlePlay(item.id);
                                }}
                                className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-lg hover:scale-110 transition-transform"
                                title="Lire maintenant"
                              >
                                <Play size={18} className="fill-black ml-0.5" />
                              </button>
                            </div>
                          </div>

                          <div className="p-3 flex-1 flex flex-col justify-between">
                            <div>
                              <VideoTitleTooltip
                                item={item}
                                as="p"
                                titleClassName="text-white text-xs font-semibold leading-tight group-hover:text-zinc-200"
                                lineClamp={2}
                              />
                              <p className="text-zinc-400 text-[11px] mt-1 line-clamp-1">
                                {item.channel}
                              </p>
                            </div>
                            <div className="flex items-center justify-between text-[10px] text-zinc-500 mt-2 pt-2 border-t border-zinc-900">
                              <span>{item.categories[0]}</span>
                              <span>{item.year}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* VIEW 2.5: LES SAVANTS DE LA SUNNAH DEDICATED HUB */}
          {currentCategoryTab === "savants-sunnah" && (
            <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-12 space-y-8">
              <div className="border-b border-zinc-800/80 pb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                    <span>💎 Les Savants de la Sunnah</span>
                    <span className="text-xs bg-emerald-950 text-emerald-300 font-semibold px-2.5 py-0.5 rounded-full border border-emerald-800">
                      {savantsSunnahItems.length} Vidéos · Fatwas & Rappels
                    </span>
                  </h2>
                  <p className="text-zinc-400 text-sm mt-1">
                    Paroles précieuses, fatwas, sagesses et exhortations des grands savants de l'Islam (Cheikh Al-Rouhayli, Cheikh Al-Badr, Cheikh Al-Fawzân, Cheikh Sindi, Cheikh Al-Utheymîn...)
                  </p>
                </div>
                <button
                  onClick={() => setCurrentCategoryTab("all")}
                  className="text-xs text-zinc-400 hover:text-white bg-zinc-900 px-3 py-1.5 rounded-lg border border-zinc-800 transition-colors"
                >
                  ← Revenir à l'accueil
                </button>
              </div>

              {/* Sub-rows */}
              <ContentRow
                label="🔥 Nouveautés & Conseils Majeurs des Savants"
                items={savantsSunnahItems.filter((it) => it.isNew)}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />

              <ContentRow
                label="✨ Croyance (Tawhid), Foi & Sagesse"
                items={savantsSunnahItems.filter(
                  (it) =>
                    it.categories.includes("Miracles du Coran") ||
                    it.title.toLowerCase().includes("croyance") ||
                    it.title.toLowerCase().includes("tawhid") ||
                    it.title.toLowerCase().includes("foi") ||
                    it.title.toLowerCase().includes("coeur")
                )}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />

              <ContentRow
                label="🏡 Famille, Foyer, Épreuves & Repentir"
                items={savantsSunnahItems.filter(
                  (it) =>
                    it.title.toLowerCase().includes("mariage") ||
                    it.title.toLowerCase().includes("foyer") ||
                    it.title.toLowerCase().includes("femme") ||
                    it.title.toLowerCase().includes("homme") ||
                    it.title.toLowerCase().includes("enfant") ||
                    it.title.toLowerCase().includes("parent") ||
                    it.title.toLowerCase().includes("péché") ||
                    it.title.toLowerCase().includes("repentir")
                )}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />

              {/* Grille complète de toutes les vidéos de la chaîne */}
              <div className="bg-zinc-900/40 p-4 sm:p-6 rounded-2xl border border-zinc-800/80">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-white font-bold text-base sm:text-lg">
                      Tous les Rappels des Savants ({savantsSunnahItems.length})
                    </h3>
                    <p className="text-zinc-400 text-xs mt-0.5">
                      Accédez à l'intégralité des 121 extraits et enseignements de la chaîne @SavantsSunnah
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
                  {savantsSunnahItems.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => handleInfo(item.id)}
                      className="video-thumb-interactive group bg-zinc-950/80 hover:bg-zinc-800/90 border border-zinc-800/80 rounded-xl cursor-pointer flex flex-col shadow relative"
                    >
                      <div className="relative aspect-video w-full overflow-hidden rounded-t-xl bg-zinc-900">
                        <img
                          src={item.image}
                          alt={item.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          onError={(e) => {
                            const img = e.target as HTMLImageElement;
                            if (!img.src.includes("hqdefault")) {
                              img.src = `https://i.ytimg.com/vi/${item.youtubeId}/hqdefault.jpg`;
                            }
                          }}
                        />
                        {item.isNew && (
                          <span className="absolute top-2 left-2 bg-emerald-600 text-white text-[9px] font-black px-1.5 py-0.2 rounded shadow uppercase tracking-wider">
                            NOUVEAU
                          </span>
                        )}
                        <span className="absolute bottom-2 right-2 bg-black/80 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                          {item.duration}
                        </span>
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePlay(item.id);
                            }}
                            className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shadow-lg hover:scale-110 transition-transform"
                            title="Lire maintenant"
                          >
                            <Play size={18} className="fill-black ml-0.5" />
                          </button>
                        </div>
                      </div>

                      <div className="p-3 flex-1 flex flex-col justify-between">
                        <div>
                          <VideoTitleTooltip
                            item={item}
                            as="p"
                            titleClassName="text-white text-xs font-semibold leading-tight group-hover:text-emerald-300 transition-colors"
                            lineClamp={2}
                          />
                          <p className="text-emerald-400 text-[11px] mt-1 line-clamp-1 font-medium">
                            {item.channel}
                          </p>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-zinc-500 mt-2 pt-2 border-t border-zinc-900">
                          <span>{item.categories[0]}</span>
                          <span>{item.year}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* VIEW 3: CREATORS CATALOGUE */}
          {currentCategoryTab === "creators" && (
            <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-12 space-y-8">
              <div className="border-b border-zinc-800/80 pb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-bold text-white">
                    Catalogue par Créateurs & Lieux Saints
                  </h2>
                  <p className="text-zinc-400 text-sm mt-1">
                    Explorez les créations immersives et les archives des Haramain
                  </p>
                </div>
                <button
                  onClick={() => setCurrentCategoryTab("all")}
                  className="text-xs text-zinc-400 hover:text-white bg-zinc-900 px-3 py-1.5 rounded-lg border border-zinc-800"
                >
                  ← Revenir à l'accueil
                </button>
              </div>

              <ContentRow
                label="📚 Din-ul-Qayyima — Mohamed Nadhir (Enseignements & Fiqh)"
                items={getContentByChannel("Din-ul-Qayyima")}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />
              <ContentRow
                label="🌟 NARRO DIN (Voyages & Histoires Prophétiques)"
                items={getContentByChannel("NARRO DIN")}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />
              <ContentRow
                label="🕌 Archives & Récitations des Haramain (1980 - 2000)"
                items={getContentByChannel("Récitations Haramain")}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />
              <ContentRow
                label="Les Récits de NARRO"
                items={getContentByChannel("NARRO")}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />
              <ContentRow
                label="Les Émissions de Yacine"
                items={getContentByChannel("Yacine")}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />
              <ContentRow
                label="Towards Eternity (Méditations & Rappels)"
                items={getContentByChannel("Towards Eternity")}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />
              <ContentRow
                label="Croyant Rationnel (Miracles & Science)"
                items={getContentByChannel("Croyant Rationnel")}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />
              <ContentRow
                label="🧭 Sur le chemin de la prophétie (Témoignages & Récits)"
                items={getContentByChannel("Sur le chemin de la prophétie")}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />
              <ContentRow
                label="Minute Islam (Rappels Courts & Sagesses)"
                items={getContentByChannel("Minute Islam")}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />
              <ContentRow
                label="🏛️ Averroès Histoire (Histoire & Civilisation Islamique)"
                items={getContentByChannel("Averroès Histoire")}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />
              <ContentRow
                label="📖 Minhaj An-Nubuwwah (Enseignements & Rappels Prophétiques)"
                items={getContentByChannel("Minhaj An-Nubuwwah")}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />
              <ContentRow
                label="🎬 Darifton Prod (Documentaires, Récits & Histoire)"
                items={getContentByChannel("Darifton Prod")}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />
              <ContentRow
                label="💡 L'Islam Simplement (Apprentissage & Rappels Accessibles)"
                items={getContentByChannel("L'Islam Simplement")}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />
              <ContentRow
                label="🧢 Blue Casquette (Enquêtes, Réflexions & Société)"
                items={getContentByChannel("Blue Casquette")}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />
              <ContentRow
                label="🔍 La Quête (Découverte, Réactions & Dialogue)"
                items={getContentByChannel("La Quête")}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />
              <ContentRow
                label="💎 Les Savants de la Sunnah (Extraits, Fatwas & Rappels)"
                items={getContentByChannel("Les Savants de la Sunnah")}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />
              <ContentRow
                label="🌱 Purification & Education (Abou Ibrahim Mounir — Foi & Tafsir)"
                items={getContentByChannel("Purification & Education")}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />
              <ContentRow
                label="🕌 Mosquée Mirail Toulouse (L'Islam au quotidien, Conférences & Enseignements)"
                items={getContentByChannel("Mosquée Mirail Toulouse")}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />
              <ContentRow
                label="🎙️ Dourous.net (Nader Abou Anas — Conférences, Éthique & Rappels)"
                items={getContentByChannel("Dourous.net")}
                onPlay={handlePlay}
                onInfo={handleInfo}
              />
            </div>
          )}
        </main>

        {/* Clean Structured Footer */}
        <footer className="mt-auto border-t border-zinc-900 bg-zinc-950 px-[max(1.25rem,env(safe-area-inset-left,0px))] pr-[max(1.25rem,env(safe-area-inset-right,0px))] pt-12 pb-[max(6.5rem,calc(env(safe-area-inset-bottom,0px)+5rem))] sm:pb-[max(4rem,env(safe-area-inset-bottom,0px))] text-zinc-500 text-sm">
          <div className="max-w-screen-2xl mx-auto space-y-8">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 text-xs sm:text-sm">
              <div className="space-y-2.5">
                <p className="text-white font-semibold text-xs uppercase tracking-wider">
                  Catalogues
                </p>
                <ul className="space-y-2">
                  <li>
                    <button
                      onClick={() => {
                        setCurrentCategoryTab("Prophètes");
                        scrollAppToTop();
                      }}
                      className="hover:text-white transition-colors"
                    >
                      Récits des Prophètes
                    </button>
                  </li>
                  <li>
                    <button
                      onClick={() => {
                        setCurrentCategoryTab("Compagnons");
                        scrollAppToTop();
                      }}
                      className="hover:text-white transition-colors"
                    >
                      Vie des Compagnons
                    </button>
                  </li>
                  <li>
                    <button
                      onClick={() => {
                        setCurrentCategoryTab("Miracles du Coran");
                        scrollAppToTop();
                      }}
                      className="hover:text-white transition-colors"
                    >
                      Miracles du Coran
                    </button>
                  </li>
                  <li>
                    <button
                      onClick={() => setShowCatalog(true)}
                      className="hover:text-white transition-colors"
                    >
                      Tout le catalogue (Filtres)
                    </button>
                  </li>
                  <li>
                    <button
                      onClick={() => setShowRandomPage(true)}
                      className="hover:text-emerald-400 transition-colors flex items-center gap-1"
                    >
                      <span>🎲 Générateur Aléatoire</span>
                    </button>
                  </li>
                </ul>
              </div>

              <div className="space-y-2.5">
                <p className="text-white font-semibold text-xs uppercase tracking-wider">
                  Espace Pratique
                </p>
                <ul className="space-y-2">
                  <li>
                    <button
                      onClick={() => openHubWithTab("prayer")}
                      className="hover:text-white transition-colors"
                    >
                      Horaires de prière
                    </button>
                  </li>
                  <li>
                    <button
                      onClick={() => openHubWithTab("qibla")}
                      className="hover:text-white transition-colors"
                    >
                      Direction de la Qibla
                    </button>
                  </li>
                  <li>
                    <button
                      onClick={() => openHubWithTab("tasbih")}
                      className="hover:text-white transition-colors"
                    >
                      Compteur de Tasbih
                    </button>
                  </li>
                  <li>
                    <button
                      onClick={() => openHubWithTab("duas")}
                      className="hover:text-white transition-colors"
                    >
                      Invocations (Douas)
                    </button>
                  </li>
                </ul>
              </div>

              <div className="space-y-2.5">
                <p className="text-white font-semibold text-xs uppercase tracking-wider">
                  Ma Bibliothèque
                </p>
                <ul className="space-y-2">
                  <li>
                    <button
                      onClick={() => setShowMyList(true)}
                      className="hover:text-white transition-colors flex items-center gap-1.5"
                    >
                      <Bookmark size={13} /> Ma Liste
                    </button>
                  </li>
                  <li>
                    <button
                      onClick={() => setShowWatchHistory(true)}
                      className="hover:text-white transition-colors flex items-center gap-1.5"
                    >
                      <Clock3 size={13} /> Historique
                    </button>
                  </li>
                </ul>
              </div>

              <div className="space-y-2.5">
                <p className="text-white font-semibold text-xs uppercase tracking-wider">
                  Compte & Légal
                </p>
                <ul className="space-y-2">
                  <li>
                    <button
                      onClick={() => setShowAccountSettings(true)}
                      className="hover:text-white transition-colors"
                    >
                      Paramètres du compte
                    </button>
                  </li>
                  <li>
                    <button
                      onClick={() => setLegalModal("privacy")}
                      className="hover:text-white transition-colors"
                    >
                      Confidentialité
                    </button>
                  </li>
                  <li>
                    <button
                      onClick={() => setLegalModal("terms")}
                      className="hover:text-white transition-colors"
                    >
                      Conditions d'utilisation
                    </button>
                  </li>
                </ul>
              </div>
            </div>

            {/* Brand & Platform Info */}
            <div className="pt-6 border-t border-zinc-900/80 flex flex-col gap-2 text-xs text-zinc-400">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-sm text-white tracking-tight">SiratStream</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[10px] font-semibold">
                  100% Gratuit · Sans Abonnement
                </span>
              </div>
              <p className="text-zinc-400 text-xs leading-relaxed max-w-2xl">
                <strong>SiratStream</strong> est accessible gratuitement et sans aucun abonnement. Retrouvez en accès libre la plateforme de streaming musulman pour les récitations du Noble Coran, enseignements spirituels, récits prophétiques et horaires de prière.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-zinc-900 text-xs">
              <p className="flex items-center gap-1.5">
                <span>© {new Date().getFullYear()} SiratStream · Accès libre et gratuit pour la communauté</span>
              </p>
              <p className="text-zinc-600">
                Contenus vidéos issus de créateurs YouTube indépendants
              </p>
            </div>
          </div>
        </footer>
      </div>

      {/* Modals & Fullscreens — en dehors du cadre pour rester en plein écran réel */}
      {/* Modals with AnimatePresence */}
      <AnimatePresence>
        {playingItem && (
          <PlayerModal
            key="player-modal"
            item={playingItem}
            initialStartTime={playerStartTime}
            initialAudioMode={playerAudioMode}
            onClose={handleClosePlayer}
            onMinimize={handleMinimizePlayer}
            onChangeItem={handlePlay}
          />
        )}
      </AnimatePresence>

      {!playingItem && miniItem && (
        <MiniPlayer
          item={miniItem}
          initialTime={minimizedItem?.time}
          mode={minimizedItem?.mode || "video"}
          onExpand={handleExpandMiniPlayer}
          onClose={handleCloseMiniPlayer}
        />
      )}

      <AnimatePresence>
        {infoItem && (
          <InfoModal
            key="info-modal"
            item={infoItem}
            onClose={handleCloseInfo}
            onPlay={handlePlay}
          />
        )}
      </AnimatePresence>

      <Suspense fallback={null}>
        <AnimatePresence>
          {showPersonalSpace && (
            <PersonalSpaceModal
              key="personal-space-modal"
              onClose={() => setShowPersonalSpace(false)}
              onPlayVideo={handlePlay}
              onOpenIslamicHub={() => openHubWithTab("prayer")}
              onOpenCreatorStudio={() => setShowCreatorStudio(true)}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showSuggestions && (
            <VideoSuggestionModal
              key="suggestions-modal"
              onClose={() => setShowSuggestions(false)}
              onPlayVideo={handlePlay}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showMyList && (
            <MyListModal
              key="mylist-modal"
              onClose={() => setShowMyList(false)}
              onPlay={handlePlay}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showWatchHistory && (
            <WatchHistoryModal
              key="history-modal"
              onClose={() => setShowWatchHistory(false)}
              onPlay={handlePlay}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showAccountSettings && (
            <AccountSettingsModal
              key="settings-modal"
              initialTab={accountSettingsTab}
              onClose={() => setShowAccountSettings(false)}
              onPlayVideo={handlePlay}
              onOpenLegal={(type) => {
                setShowAccountSettings(false);
                setLegalModal(type);
              }}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showCatalog && (
            <CatalogPage
              key="catalog-page"
              initialCategories={catalogInitialCategories}
              onClose={() => {
                setShowCatalog(false);
                setCatalogInitialCategories(undefined);
              }}
              onPlay={handlePlay}
              onInfo={handleInfo}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showRandomPage && (
            <RandomPage
              key="random-page"
              onClose={() => setShowRandomPage(false)}
              onPlay={(id) => {
                setShowRandomPage(false);
                handlePlay(id);
              }}
              onBrowseCatalog={(cats) => {
                setCatalogInitialCategories(cats);
                setShowRandomPage(false);
                setShowCatalog(true);
              }}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {islamicHubTab && (
            <IslamicHubModal
              key="hub-modal"
              initialTab={islamicHubTab}
              onClose={() => setIslamicHubTab(null)}
              onPlayVideo={(video) => handlePlay(video.id)}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showGoogleMaps && (
            <GoogleMapsExplorerModal
              key="google-maps-explorer-modal"
              isOpen={showGoogleMaps}
              onClose={() => setShowGoogleMaps(false)}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {(shortsEnabled || Boolean(initialShortId)) && showShorts && (
            <ShortsPage
              key="shorts-page"
              initialShortId={initialShortId}
              onClose={() => {
                setShowShorts(false);
                setInitialShortId(undefined);
              }}
              onSelectContent={(id) => {
                setShowShorts(false);
                handlePlay(id);
              }}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {shortsEnabled && showShortsCatalog && (
            <ShortsCatalogPage
              key="shorts-catalog-modal"
              onClose={() => setShowShortsCatalog(false)}
              onPlayShort={(id) => {
                setShowShortsCatalog(false);
                setInitialShortId(id);
                setShowShorts(true);
              }}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {legalModal && (
            <LegalModal
              key="legal-modal"
              type={legalModal}
              onClose={() => setLegalModal(null)}
            />
          )}
        </AnimatePresence>

        {/* Creator Studio & AI Assistant Modal */}
        <AnimatePresence>
          {showCreatorStudio && (
            <CreatorStudioModal
              key="creator-studio-dialog"
              onClose={() => setShowCreatorStudio(false)}
              onPlayVideo={(item) => handlePlay(item.id)}
            />
          )}
        </AnimatePresence>

        {/* Universal AI Assistant Modal */}
        {showAIAssistant && (
          <AIAssistantModal
            isOpen={showAIAssistant}
            onClose={() => setShowAIAssistant(false)}
            onSelectContent={handlePlay}
            onOpenIslamicHubTab={(tab) => {
              setShowAIAssistant(false);
              openHubWithTab(tab as any);
            }}
            onOpenMyList={() => {
              setShowAIAssistant(false);
              setShowMyList(true);
            }}
            onOpenCatalog={() => {
              setShowAIAssistant(false);
              setShowCatalog(true);
            }}
          />
        )}
      </Suspense>

      {/* Floating Creator Studio Button (Discreet, hidden on mobile to avoid layout crowding; accessible in ProfileMenu) */}
      {isCreator && (
        <button
          onClick={() => setShowCreatorStudio(true)}
          className="fixed bottom-[max(1.5rem,env(safe-area-inset-bottom,0px))] left-[max(1.5rem,env(safe-area-inset-left,0px))] z-30 hidden md:flex items-center gap-2 px-3.5 py-2 bg-zinc-900/90 hover:bg-zinc-800 text-amber-300 hover:text-white rounded-full shadow-2xl border border-amber-500/40 hover:scale-105 active:scale-95 transition-all group backdrop-blur-md"
          title="Ouvrir le Studio Créateur (IA Studio)"
        >
          <Wand2 size={15} className="text-amber-400 group-hover:rotate-12 transition-transform" />
          <span className="text-xs font-bold tracking-tight">Studio Créateur</span>
          <span className="px-1.5 py-0.5 bg-amber-400/20 text-amber-200 rounded text-[9px] font-black uppercase tracking-wider border border-amber-500/30">
            ADMIN
          </span>
        </button>
      )}

      {/* Floating Noor IA Assistant Button (Hidden when MiniPlayer is active to prevent overlapping) */}
      {!miniItem && (
        <button
          onClick={() => setShowAIAssistant(true)}
          className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom,0px))] right-[max(1rem,env(safe-area-inset-right,0px))] sm:bottom-[max(1.5rem,env(safe-area-inset-bottom,0px))] sm:right-[max(1.5rem,env(safe-area-inset-right,0px))] z-30 flex items-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 bg-emerald-600/90 hover:bg-emerald-500 text-white rounded-full shadow-2xl shadow-emerald-950/80 border border-emerald-400/40 hover:scale-105 active:scale-95 transition-all group backdrop-blur-md"
          title="Discuter avec Noor IA (Assistant Universel)"
        >
          <div className="relative">
            <Sparkles size={16} className="text-emerald-200 animate-pulse" />
            <span className="absolute -top-1 -right-1 w-2 h-2 bg-emerald-300 rounded-full animate-ping" />
          </div>
          <span className="text-xs sm:text-sm font-bold tracking-tight">Noor IA</span>
        </button>
      )}
    </div>
  );
}

function RootApp() {
  const { user, loading: authLoading, pendingSharedTarget, sharedLinkAuthRequired } = useAuth();
  const { activeProfile, loading: profileLoading } = useViewerProfile();

  // Initialisation et veille autonome de l'IA Gardienne 24/7
  useEffect(() => {
    autonomousAIGuardian.initialize();
  }, []);

  const [showIntro, setShowIntro] = useState(() => {
    if (typeof window === "undefined") return false;
    // Skip intro splash on shared links so authentication is demanded immediately
    if (parseSharedLinkFromSearch(window.location.search)) {
      return false;
    }
    try {
      return sessionStorage.getItem("intro_played") !== "true";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (pendingSharedTarget && showIntro) {
      setShowIntro(false);
    }
  }, [pendingSharedTarget, showIntro]);

  const handleIntroComplete = useCallback(() => {
    try {
      sessionStorage.setItem("intro_played", "true");
    } catch {
      // Ignore if storage is blocked
    }
    setShowIntro(false);
  }, []);

  const requiresAuthentication = !user || (pendingSharedTarget !== null && sharedLinkAuthRequired);

  return (
    <>
      <AppUpdateNotifier />
      {showIntro && <IntroSplash onComplete={handleIntroComplete} />}

      {authLoading && !showIntro ? (
        <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
          <Loader2 size={40} className="text-white animate-spin" />
        </div>
      ) : requiresAuthentication ? (
        <AuthScreen />
      ) : profileLoading && !activeProfile ? (
        <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
          <Loader2 size={40} className="text-white animate-spin" />
        </div>
      ) : !activeProfile ? (
        <PageTransition key="profile-select">
          <ProfileSelector onSelect={() => {}} />
        </PageTransition>
      ) : (
        <CreatorCatalogProvider>
          <MyListProvider>
            <MainStreamingApp />
          </MyListProvider>
        </CreatorCatalogProvider>
      )}
    </>
  );
}

export default function App() {
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener("gmp-quota-exceeded", handleQuotaExceeded);
    return () => window.removeEventListener("gmp-quota-exceeded", handleQuotaExceeded);
  }, []);

  // Synchronize canonical, hreflang, OpenGraph, and redirect all visitors automatically when a new domain is configured
  useEffect(() => {
    const syncHeadMetadata = () => {
      try {
        const origin = getPublicOrigin();
        const canonicalUrl = origin + window.location.pathname;
        const ogImageUrl = `${origin}/og-image.jpg`;

        const canonicalEl = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
        if (canonicalEl) canonicalEl.href = canonicalUrl;

        document.querySelectorAll<HTMLLinkElement>('link[rel="alternate"][hreflang]').forEach((el) => {
          el.href = canonicalUrl;
        });

        const imageSrcEl = document.querySelector<HTMLLinkElement>('link[rel="image_src"]');
        if (imageSrcEl) imageSrcEl.href = ogImageUrl;

        const ogUrlEl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
        if (ogUrlEl) ogUrlEl.content = canonicalUrl;

        const ogImageEl = document.querySelector<HTMLMetaElement>('meta[property="og:image"]');
        if (ogImageEl) ogImageEl.content = ogImageUrl;

        const ogImageSecureEl = document.querySelector<HTMLMetaElement>('meta[property="og:image:secure_url"]');
        if (ogImageSecureEl) ogImageSecureEl.content = ogImageUrl;

        const twitterImageEl = document.querySelector<HTMLMetaElement>('meta[name="twitter:image"]');
        if (twitterImageEl) twitterImageEl.content = ogImageUrl;

        const thumbnailEl = document.querySelector<HTMLMetaElement>('meta[name="thumbnail"]');
        if (thumbnailEl) thumbnailEl.content = ogImageUrl;

        if (isVercelHostname(window.location.hostname) && isUsingConfiguredCustomOrigin()) {
          document.querySelectorAll<HTMLMetaElement>('meta[name="robots"], meta[name="googlebot"], meta[name="bingbot"]').forEach((el) => {
            el.content = "noindex, nofollow";
          });
        }
      } catch {
        // Ignore DOM sync errors in restricted contexts
      }
    };

    syncHeadMetadata();

    const envOrigin = getEnvPublicOrigin();
    if (envOrigin) {
      void redirectAllUsersToDomain(envOrigin);
    }

    let unsubscribe: (() => void) | undefined;
    try {
      const redirectRef = doc(db, "app_config", "domain_redirect");
      unsubscribe = onSnapshot(
        redirectRef,
        (snap) => {
          if (!snap.exists()) {
            setLiveDomainRedirectOrigin(null);
            syncHeadMetadata();
            return;
          }
          const data = snap.data() as { enabled?: boolean; targetOrigin?: string } | undefined;
          const normalized = data?.enabled ? normalizeDomainOrigin(data?.targetOrigin) : null;
          setLiveDomainRedirectOrigin(normalized);
          syncHeadMetadata();
          if (normalized) {
            void redirectAllUsersToDomain(normalized);
          }
        },
        (error) => {
          handleFirestoreError(error, OperationType.GET, "app_config/domain_redirect");
        }
      );
    } catch {
      // Ignore listener setup errors if offline
    }

    return () => {
      unsubscribe?.();
    };
  }, []);

  return (
    <ThemeProvider>
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{" "}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{" "}
            for instructions to update your account.
          </span>
        </div>
      )}
      <AuthProvider>
        <ViewerProfileProvider>
          <RootApp />
        </ViewerProfileProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}