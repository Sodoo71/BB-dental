"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  KeyRound,
  Loader2,
  LockKeyhole,
  Mail,
  MessageSquare,
  Phone,
  ShieldCheck,
  User,
  UserPlus,
} from "lucide-react";
import AuthStory, { AuthMobileBrand } from "./auth-story";
import PasswordInput from "./password-input";
import { api } from "../erp/ui";

export type AuthFormMode = "register" | "forgot" | "reset";

interface AuthFormProps {
  mode: AuthFormMode;
}

const MODE_META: Record<
  AuthFormMode,
  {
    kicker: string;
    title: string;
    submitLabel: string;
    defaultError: string;
  }
> = {
  register: {
    kicker: "ШИНЭ АЖИЛТНЫ БҮРТГЭЛ",
    title: "Ажилтны бүртгэл",
    submitLabel: "Бүртгэл үүсгэх",
    defaultError: "Бүртгэл үүсгэхэд алдаа гарлаа.",
  },
  forgot: {
    kicker: "НУУЦ ҮГ СЭРГЭЭХ",
    title: "Нууц үг мартсан уу?",
    submitLabel: "Сэргээх холбоос авах",
    defaultError: "Сэргээх хүсэлт илгээхэд алдаа гарлаа.",
  },
  reset: {
    kicker: "НУУЦ ҮГ ШИНЭЧЛЭХ",
    title: "Шинэ нууц үг",
    submitLabel: "Нууц үг шинэчлэх",
    defaultError: "Нууц үг шинэчлэхэд алдаа гарлаа.",
  },
};

export default function AuthForm({ mode }: AuthFormProps) {
  const errorRef = useRef<HTMLDivElement>(null);

  const [busy, setBusy] = useState(false);
  const [resetChannel, setResetChannel] = useState<"telegram" | "email">(
    "telegram",
  );
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (error) {
      errorRef.current?.focus();
    }
  }, [error]);

  // Горим солигдоход өмнөх төлөвийг цэвэрлэнэ (render үед, effect-гүй)
  const [prevMode, setPrevMode] = useState(mode);
  if (prevMode !== mode) {
    setPrevMode(mode);
    setError("");
    setSuccess("");
    setBusy(false);
  }

  const meta = MODE_META[mode];

  const subtitle =
    mode === "register"
      ? "Бүртгэлийн эрх эмнэлгийн одоогийн зөвшөөрлийн тохиргоогоор идэвхжинэ."
      : mode === "forgot"
        ? resetChannel === "telegram"
          ? "Бүртгэлтэй утсаа оруулна уу. Сэргээх холбоос таны бүртгэлтэй Telegram руу очно."
          : "Бүртгэлтэй имэйл рүү сэргээх холбоос илгээнэ."
        : "Шинэ нууц үгээ хоёр удаа оруулна уу.";

  function renderHeaderIcon() {
    if (success) return <Check size={24} strokeWidth={2.4} />;
    if (mode === "register") return <UserPlus size={24} strokeWidth={2.2} />;
    if (mode === "forgot") return <KeyRound size={24} strokeWidth={2.2} />;
    return <LockKeyhole size={24} strokeWidth={2.2} />;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const form = event.currentTarget;
    const rawData = Object.fromEntries(new FormData(form));
    const payload: Record<string, unknown> = { ...rawData };

    if (typeof payload.name === "string") {
      payload.name = payload.name.trim();
    }

    if (typeof payload.phone === "string") {
      const digits = payload.phone.replace(/\D/g, "");
      if (
        mode === "register" ||
        (mode === "forgot" && resetChannel === "telegram")
      ) {
        if (digits.length !== 8) {
          setError("8 оронтой утасны дугаараа зөв оруулна уу.");
          return;
        }
      }
      payload.phone = digits;
    }

    if (typeof payload.email === "string") {
      payload.email = payload.email.trim().toLowerCase();
    }

    if (typeof payload.telegramChatId === "string") {
      const cleanChatId = payload.telegramChatId.replace(/\D/g, "");
      payload.telegramChatId = cleanChatId || undefined;
    }

    if (mode !== "forgot") {
      if (String(payload.password ?? "").length < 8) {
        setError("Нууц үг хамгийн багадаа 8 тэмдэгттэй байх ёстой.");
        return;
      }
      if (payload.password !== payload.passwordConfirmation) {
        setError("Давтан нууц үг таарахгүй байна.");
        return;
      }
    }

    if (mode === "reset") {
      const token =
        new URLSearchParams(window.location.search).get("token")?.trim() || "";
      if (!token) {
        setError("Сэргээх холбоосын токен олдсонгүй. Дахин хүсэлт илгээнэ үү.");
        return;
      }
      payload.token = token;
    }

    const endpoint =
      mode === "register"
        ? "/api/auth/register"
        : mode === "forgot"
          ? "/api/auth/forgot-password"
          : "/api/auth/reset-password";

    setBusy(true);
    setError("");

    try {
      const result = await api<{ message?: string }>(endpoint, "POST", payload);
      setSuccess(
        result.message ||
          (mode === "register"
            ? "Бүртгэлийн хүсэлт амжилттай илгээгдлээ."
            : mode === "forgot"
              ? "Сэргээх холбоос илгээгдлээ."
              : "Нууц үг амжилттай шинэчлэгдлээ."),
      );
      form.reset();
    } catch (err) {
      setError(
        err instanceof Error && err.message ? err.message : meta.defaultError,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <AuthStory />

      <div className="login-form-side">
        <div className="login-top-bar">
          <AuthMobileBrand />
          <Link className="back-link" href="/login">
            <ArrowLeft size={16} />
            <span>Нэвтрэх хэсэг</span>
          </Link>
        </div>

        <div className="login-card-wrapper">
          <form
            className={`login-form ${mode === "register" ? "register-form" : ""}`}
            onSubmit={submit}
            noValidate
          >
            <div className="login-header">
              <div className="login-lock" aria-hidden="true">
                {renderHeaderIcon()}
              </div>
              <span className="erp-kicker">{meta.kicker}</span>
              <h2>{meta.title}</h2>
              <p className="login-subtitle">{subtitle}</p>
            </div>

            {success ? (
              <div className="auth-success" role="status">
                <p>{success}</p>
                <Link className="erp-primary" href="/login">
                  <span>Нэвтрэх</span>
                  <ArrowRight size={17} aria-hidden="true" />
                </Link>
              </div>
            ) : (
              <>
                <div className="login-fields">
                  {mode === "register" && (
                    <>
                      <label htmlFor="auth-name" className="login-label">
                        <span>Овог нэр</span>
                        <div className="login-input">
                          <User
                            size={18}
                            className="input-icon"
                            aria-hidden="true"
                          />
                          <input
                            id="auth-name"
                            name="name"
                            type="text"
                            required
                            maxLength={200}
                            autoComplete="name"
                            placeholder="Ж нь: Б. Болд"
                            disabled={busy}
                          />
                        </div>
                      </label>

                      <label htmlFor="auth-phone" className="login-label">
                        <span>Утасны дугаар</span>
                        <div className="login-input">
                          <Phone
                            size={18}
                            className="input-icon"
                            aria-hidden="true"
                          />
                          <input
                            id="auth-phone"
                            name="phone"
                            type="tel"
                            inputMode="tel"
                            required
                            maxLength={15}
                            autoComplete="tel"
                            placeholder="8811 2233"
                            disabled={busy}
                          />
                        </div>
                      </label>
                    </>
                  )}

                  {mode === "forgot" && (
                    <div className="login-label">
                      <span>Сэргээх арга</span>
                      <div
                        className="channel-switch"
                        role="group"
                        aria-label="Сэргээх арга"
                      >
                        <button
                          type="button"
                          className={`channel-btn ${resetChannel === "telegram" ? "is-active" : ""}`}
                          onClick={() => {
                            setResetChannel("telegram");
                            setError("");
                          }}
                          disabled={busy}
                        >
                          <MessageSquare size={16} aria-hidden="true" />
                          <span>Telegram</span>
                        </button>
                        <button
                          type="button"
                          className={`channel-btn ${resetChannel === "email" ? "is-active" : ""}`}
                          onClick={() => {
                            setResetChannel("email");
                            setError("");
                          }}
                          disabled={busy}
                        >
                          <Mail size={16} aria-hidden="true" />
                          <span>Имэйл</span>
                        </button>
                      </div>
                      <input
                        type="hidden"
                        name="channel"
                        value={resetChannel}
                      />
                    </div>
                  )}

                  {mode === "forgot" && resetChannel === "telegram" && (
                    <>
                      <label htmlFor="auth-phone" className="login-label">
                        <span>Бүртгэлтэй утас</span>
                        <div className="login-input">
                          <Phone
                            size={18}
                            className="input-icon"
                            aria-hidden="true"
                          />
                          <input
                            id="auth-phone"
                            name="phone"
                            type="tel"
                            inputMode="tel"
                            required
                            maxLength={15}
                            autoComplete="tel"
                            placeholder="8811 2233"
                            disabled={busy}
                          />
                        </div>
                      </label>
                      <small className="telegram-help">
                        Эмнэлгийн bot дээр /start дарсан байх шаардлагатай.
                        Холбоос бүртгэл дээр хадгалсан хувийн Telegram Chat ID
                        руу очно.
                      </small>
                    </>
                  )}

                  {(mode === "register" ||
                    (mode === "forgot" && resetChannel === "email")) && (
                    <label htmlFor="auth-email" className="login-label">
                      <span>Имэйл</span>
                      <div className="login-input">
                        <Mail
                          size={18}
                          className="input-icon"
                          aria-hidden="true"
                        />
                        <input
                          id="auth-email"
                          name="email"
                          type="email"
                          required
                          maxLength={254}
                          autoComplete="email"
                          placeholder="name@example.com"
                          disabled={busy}
                        />
                      </div>
                    </label>
                  )}

                  {mode === "register" && (
                    <>
                      <label
                        htmlFor="auth-requestedRole"
                        className="login-label"
                      >
                        <span>Хүсэж буй эрх</span>
                        <div className="login-input">
                          <select
                            id="auth-requestedRole"
                            name="requestedRole"
                            defaultValue="DOCTOR"
                            disabled={busy}
                          >
                            <option value="DOCTOR">Эмч</option>
                            <option value="RECEPTION">Ресепшн</option>
                          </select>
                        </div>
                      </label>

                      <label
                        htmlFor="auth-telegramChatId"
                        className="login-label"
                      >
                        <span>
                          Telegram ID <small>(заавал биш)</small>
                        </span>
                        <div className="login-input">
                          <MessageSquare
                            size={18}
                            className="input-icon"
                            aria-hidden="true"
                          />
                          <input
                            id="auth-telegramChatId"
                            name="telegramChatId"
                            inputMode="numeric"
                            maxLength={20}
                            placeholder="Тоон Chat ID"
                            disabled={busy}
                          />
                        </div>
                      </label>

                      <small className="telegram-help">
                        Эмнэлгийн Telegram bot дээр /start дарсны дараа Chat
                        ID-гаа оруулна уу.
                      </small>
                    </>
                  )}

                  {mode !== "forgot" && (
                    <>
                      <label htmlFor="auth-password" className="login-label">
                        <span>Нууц үг</span>
                        <div className="login-input">
                          <LockKeyhole
                            size={18}
                            className="input-icon"
                            aria-hidden="true"
                          />
                          <PasswordInput
                            id="auth-password"
                            name="password"
                            required
                            minLength={8}
                            maxLength={72}
                            autoComplete="new-password"
                            placeholder="Хамгийн багадаа 8 тэмдэгт"
                            disabled={busy}
                          />
                        </div>
                      </label>

                      <label
                        htmlFor="auth-passwordConfirmation"
                        className="login-label"
                      >
                        <span>Нууц үг давтах</span>
                        <div className="login-input">
                          <LockKeyhole
                            size={18}
                            className="input-icon"
                            aria-hidden="true"
                          />
                          <PasswordInput
                            id="auth-passwordConfirmation"
                            name="passwordConfirmation"
                            visibilityLabel="Давтан нууц үг"
                            required
                            minLength={8}
                            maxLength={72}
                            autoComplete="new-password"
                            placeholder="Нууц үгээ дахин оруулна уу"
                            disabled={busy}
                          />
                        </div>
                      </label>
                    </>
                  )}
                </div>

                {error && (
                  <div
                    className="erp-alert"
                    role="alert"
                    tabIndex={-1}
                    ref={errorRef}
                  >
                    {error}
                  </div>
                )}

                <button type="submit" className="erp-primary" disabled={busy}>
                  {busy ? (
                    <>
                      <Loader2
                        size={18}
                        className="spin-icon"
                        aria-hidden="true"
                      />
                      <span>Түр хүлээнэ үү…</span>
                    </>
                  ) : (
                    <>
                      <span>{meta.submitLabel}</span>
                      <ArrowRight size={17} aria-hidden="true" />
                    </>
                  )}
                </button>

                <div className="auth-links">
                  <Link href="/login">Нэвтрэх</Link>
                  {mode !== "register" && (
                    <Link href="/register">Бүртгэл үүсгэх</Link>
                  )}
                </div>

                <div className="login-note">
                  <ShieldCheck size={15} aria-hidden="true" />
                  <small>
                    Мэдээлэл аюулгүй сувгаар дамжиж, бүртгэл хянагдана.
                  </small>
                </div>
              </>
            )}
          </form>
        </div>

        <footer className="login-footer">© 2026 BB Dental Clinic</footer>
      </div>
    </main>
  );
}
