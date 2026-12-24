"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useRouter } from "next/navigation";
import { safeNextPath } from "@/lib/safe-redirect";
import AuthStory, { AuthMark } from "./auth-story";
import { STAFF_LOGIN_LABEL } from "./site-copy";
import PasswordInput from "./password-input";

const phoneSchema = z
  .string()
  .transform((value) => value.replace(/\D/g, ""))
  .pipe(z.string().regex(/^\d{8}$/, "Утасны дугаараа 8 оронтойгоор зөв оруулна уу (жишээ: 99112233)."));

const loginSchema = z.object({
  phone: phoneSchema,
  password: z.string().min(1, "Нууц үгээ оруулна уу.").max(128),
});

const registrationSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Овог нэрээ бүтэн оруулна уу.")
      .max(200, "Овог нэр 200 тэмдэгтээс хэтрэхгүй."),
    phone: phoneSchema,
    email: z
      .union([
        z.literal(""),
        z.email("Имэйл хаяг буруу байна.").max(254),
      ])
      .transform((value) => value.trim().toLowerCase()),
    requestedRole: z.enum(["DOCTOR", "RECEPTION"]),
    password: z
      .string()
      .min(8, "Нууц үг хамгийн багадаа 8 тэмдэгт байна.")
      .max(72, "Нууц үг 72 тэмдэгтээс хэтрэхгүй.")
      .refine(
        (value) => new TextEncoder().encode(value).length <= 72,
        "Нууц үг 72 байтаас хэтрэхгүй байна.",
      ),
    passwordConfirmation: z.string(),
  })
  .refine((value) => value.password === value.passwordConfirmation, {
    path: ["passwordConfirmation"],
    message: "Давтан нууц үг таарахгүй байна.",
  });

const forgotSchema = z.object({ phone: phoneSchema });

type AuthMode = "login" | "register" | "forgot";
type MessageKind = "error" | "pending" | "success";
type PortalMessage = { kind: MessageKind; title: string; detail?: string };
type ApiReply = {
  error?: string;
  message?: string;
  approvalStatus?: string;
  role?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function postAuth(
  action: "login" | "register" | "forgot-password",
  payload: Record<string, string>,
): Promise<{ response: Response; reply: ApiReply }> {
  const response = await fetch(`/api/auth/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  let value: unknown;
  try {
    value = await response.json();
  } catch {
    value = null;
  }
  const reply: ApiReply = isRecord(value)
    ? {
        ...(typeof value.error === "string" ? { error: value.error } : {}),
        ...(typeof value.message === "string" ? { message: value.message } : {}),
        ...(typeof value.approvalStatus === "string"
          ? { approvalStatus: value.approvalStatus }
          : {}),
        ...(typeof value.role === "string" ? { role: value.role } : {}),
      }
    : {};
  return { response, reply };
}

function getErrorMessage(reply: ApiReply, fallback: string): string {
  return reply.error || reply.message || fallback;
}

export default function AuthPortal({
  initialMode,
}: {
  initialMode: AuthMode;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [message, setMessage] = useState<PortalMessage | null>(null);

  const login = useForm<
    z.input<typeof loginSchema>,
    unknown,
    z.output<typeof loginSchema>
  >({
    resolver: zodResolver(loginSchema),
    defaultValues: { phone: "", password: "" },
  });
  const registration = useForm<
    z.input<typeof registrationSchema>,
    unknown,
    z.output<typeof registrationSchema>
  >({
    resolver: zodResolver(registrationSchema),
    defaultValues: {
      name: "",
      phone: "",
      email: "",
      requestedRole: "DOCTOR",
      password: "",
      passwordConfirmation: "",
    },
  });
  const forgot = useForm<
    z.input<typeof forgotSchema>,
    unknown,
    z.output<typeof forgotSchema>
  >({
    resolver: zodResolver(forgotSchema),
    defaultValues: { phone: "" },
  });

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setMessage(null);
  };

  const submitLogin = login.handleSubmit(async (values) => {
    setMessage(null);
    try {
      const { response, reply } = await postAuth("login", values);
      if (!response.ok) {
        const detail = getErrorMessage(
          reply,
          "Утасны дугаар эсвэл нууц үг буруу байна.",
        );
        if (detail.toLocaleLowerCase("mn").includes("зөвшөөрөл хүлээж")) {
          setMessage({
            kind: "pending",
            title: "Админы баталгаажуулалт хүлээгдэж байна",
            detail,
          });
          return;
        }
        setMessage({ kind: "error", title: detail });
        return;
      }
      setMessage({
        kind: "success",
        title: "Амжилттай нэвтэрлээ. Ажлын орчин руу шилжүүлж байна.",
      });
      // Return to the page that required login (internal /erp paths only).
      const next = safeNextPath(
        new URLSearchParams(window.location.search).get("next"),
      );
      window.setTimeout(() => {
        router.push(next);
        router.refresh();
      }, 450);
    } catch {
      setMessage({
        kind: "error",
        title: "Сервертэй холбогдож чадсангүй. Дахин оролдоно уу.",
      });
    }
  });

  const submitRegistration = registration.handleSubmit(async (values) => {
    setMessage(null);
    try {
      const { response, reply } = await postAuth("register", {
        name: values.name,
        phone: values.phone,
        email: values.email,
        requestedRole: values.requestedRole,
        password: values.password,
        passwordConfirmation: values.passwordConfirmation,
      });
      if (!response.ok) {
        setMessage({
          kind: "error",
          title: getErrorMessage(reply, "Бүртгэл үүсгэхэд алдаа гарлаа."),
        });
        return;
      }
      registration.reset();
      if (reply.approvalStatus === "PENDING") {
        setMessage({
          kind: "pending",
          title: "Бүртгэлийн хүсэлт амжилттай илгээгдлээ",
          detail:
            "Нэвтрэхийн өмнө эмнэлгийн админ таны мэдээлэл, эрхийг баталгаажуулна. Баталгаажсаны дараа энэ утасны дугаараар нэвтэрнэ үү.",
        });
      } else {
        setMessage({
          kind: "success",
          title: reply.message || "Бүртгэл идэвхжлээ. Нэвтэрнэ үү.",
        });
      }
    } catch {
      setMessage({
        kind: "error",
        title: "Сервертэй холбогдож чадсангүй. Дахин оролдоно уу.",
      });
    }
  });

  const submitForgot = forgot.handleSubmit(async (values) => {
    setMessage(null);
    try {
      const { response, reply } = await postAuth("forgot-password", {
        channel: "telegram",
        phone: values.phone,
      });
      if (!response.ok) {
        setMessage({
          kind: "error",
          title: getErrorMessage(
            reply,
            "Сэргээх хүсэлт илгээхэд алдаа гарлаа.",
          ),
        });
        return;
      }
      setMessage({
        kind: "success",
        title: reply.message || "Сэргээх хүсэлт хүлээн авлаа.",
        detail:
          "Бүртгэлтэй утас Telegram-тай холбогдсон бол заавар, холбоос илгээгдэнэ.",
      });
      forgot.reset();
    } catch {
      setMessage({
        kind: "error",
        title: "Сервертэй холбогдож чадсангүй. Дахин оролдоно уу.",
      });
    }
  });

  const title =
    mode === "login"
      ? STAFF_LOGIN_LABEL
      : mode === "register"
        ? "Ажилтны бүртгэл"
        : "Нууц үг сэргээх";
  const subtitle =
    mode === "login"
      ? "Бүртгэлтэй утасны дугаар, нууц үгээ оруулна уу."
      : mode === "register"
        ? "Эмнэлгийн багт нэгдэж, эрхийн хүсэлт илгээнэ үү."
        : "Бүртгэлтэй утасны дугаараа оруулна уу.";
  const submitting =
    mode === "login"
      ? login.formState.isSubmitting
      : mode === "register"
        ? registration.formState.isSubmitting
        : forgot.formState.isSubmitting;
  return (
    <main className="login-page auth-portal">
      <div className="auth-sheet">
        <AuthStory />
        <section className="login-form-side">
          <div className="auth-heading">
            <AuthMark />
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>

          {mode === "login" && (
            <form
              id="auth-panel-login"
              className="auth-portal-form"
              onSubmit={submitLogin}
              noValidate
            >
              <label className="auth-field" htmlFor="portal-login-phone">
                <span>Утасны дугаар</span>
                <span className="auth-control">
                  <input
                    id="portal-login-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="username"
                    placeholder="99112233"
                    maxLength={16}
                    aria-invalid={Boolean(login.formState.errors.phone)}
                    {...login.register("phone")}
                  />
                </span>
                {login.formState.errors.phone?.message && (
                  <span className="auth-field-error">
                    {login.formState.errors.phone.message}
                  </span>
                )}
              </label>

              <label className="auth-field" htmlFor="portal-login-password">
                <span>Нууц үг</span>
                <span className="auth-control">
                  <PasswordInput
                    id="portal-login-password"
                    autoComplete="current-password"
                    placeholder="Нууц үгээ оруулна уу"
                    maxLength={128}
                    aria-invalid={Boolean(login.formState.errors.password)}
                    {...login.register("password")}
                  />
                </span>
                {login.formState.errors.password?.message && (
                  <span className="auth-field-error">
                    {login.formState.errors.password.message}
                  </span>
                )}
              </label>

              <button
                type="button"
                className="auth-inline-link"
                onClick={() => switchMode("forgot")}
              >
                Нууц үгээ мартсан уу?
              </button>
              {message && <MessageBadge message={message} />}
              <button className="auth-submit" type="submit" disabled={submitting}>
                <span>{submitting ? "Нэвтэрч байна…" : "Нэвтрэх"}</span>
                {submitting ? (
                  <span className="auth-spinner" aria-hidden="true" />
                ) : null}
              </button>
            </form>
          )}

          {mode === "register" && (
            <form
              className="auth-portal-form auth-registration-form"
              id="auth-panel-register"
              onSubmit={submitRegistration}
              noValidate
            >
              <label className="auth-field" htmlFor="portal-register-name">
                <span>Овог нэр</span>
                <span className="auth-control">
                  <input
                    id="portal-register-name"
                    autoComplete="name"
                    placeholder="Жишээ: Б. Болд"
                    maxLength={200}
                    aria-invalid={Boolean(registration.formState.errors.name)}
                    {...registration.register("name")}
                  />
                </span>
                {registration.formState.errors.name?.message && (
                  <span className="auth-field-error">
                    {registration.formState.errors.name.message}
                  </span>
                )}
              </label>

              <label className="auth-field" htmlFor="portal-register-phone">
                <span>Утасны дугаар</span>
                <span className="auth-control">
                  <input
                    id="portal-register-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="99112233"
                    maxLength={16}
                    aria-invalid={Boolean(registration.formState.errors.phone)}
                    {...registration.register("phone")}
                  />
                </span>
                {registration.formState.errors.phone?.message && (
                  <span className="auth-field-error">
                    {registration.formState.errors.phone.message}
                  </span>
                )}
              </label>

              <label className="auth-field" htmlFor="portal-register-email">
                <span>Имэйл <span className="auth-optional">(заавал биш)</span></span>
                <span className="auth-control">
                  <input
                    id="portal-register-email"
                    type="email"
                    autoComplete="email"
                    placeholder="name@example.com"
                    maxLength={254}
                    aria-invalid={Boolean(registration.formState.errors.email)}
                    {...registration.register("email")}
                  />
                </span>
                {registration.formState.errors.email?.message && (
                  <span className="auth-field-error">
                    {registration.formState.errors.email.message}
                  </span>
                )}
              </label>

              <label className="auth-field" htmlFor="portal-register-role">
                <span>Хүсэж буй эрх</span>
                <span className="auth-control">
                  <select
                    id="portal-register-role"
                    aria-invalid={Boolean(registration.formState.errors.requestedRole)}
                    {...registration.register("requestedRole")}
                  >
                    <option value="DOCTOR">Эмч</option>
                    <option value="RECEPTION">Ресепшн</option>
                    <option value="ADMIN" disabled>
                      Админ · админаас хүсэх
                    </option>
                  </select>
                </span>
                <span className="auth-field-hint">
                  Админ эрхийг одоогийн админ олгоно.
                </span>
              </label>

              <label className="auth-field" htmlFor="portal-register-password">
                <span>Нууц үг</span>
                <span className="auth-control">
                  <PasswordInput
                    id="portal-register-password"
                    autoComplete="new-password"
                    placeholder="Хамгийн багадаа 8 тэмдэгт"
                    maxLength={72}
                    aria-invalid={Boolean(registration.formState.errors.password)}
                    {...registration.register("password")}
                  />
                </span>
                {registration.formState.errors.password?.message && (
                  <span className="auth-field-error">
                    {registration.formState.errors.password.message}
                  </span>
                )}
              </label>

              <label className="auth-field" htmlFor="portal-register-confirm">
                <span>Нууц үг давтах</span>
                <span className="auth-control">
                  <PasswordInput
                    id="portal-register-confirm"
                    visibilityLabel="Давтан нууц үг"
                    autoComplete="new-password"
                    placeholder="Нууц үгээ дахин оруулна уу"
                    maxLength={72}
                    aria-invalid={Boolean(
                      registration.formState.errors.passwordConfirmation,
                    )}
                    {...registration.register("passwordConfirmation")}
                  />
                </span>
                {registration.formState.errors.passwordConfirmation?.message && (
                  <span className="auth-field-error">
                    {registration.formState.errors.passwordConfirmation.message}
                  </span>
                )}
              </label>

              {message && <MessageBadge message={message} />}
              <button
                className="auth-submit"
                type="submit"
                disabled={registration.formState.isSubmitting}
              >
                <span>
                  {registration.formState.isSubmitting
                    ? "Хүсэлт илгээж байна…"
                    : "Бүртгэлийн хүсэлт илгээх"}
                </span>
                {registration.formState.isSubmitting ? (
                  <span className="auth-spinner" aria-hidden="true" />
                ) : null}
              </button>
              <div className="auth-approval-note">
                <ShieldCheck size={17} aria-hidden="true" />
                <span>
                  Админ баталгаажуулсны дараа бүртгэл идэвхжиж, нэвтрэх боломжтой.
                </span>
              </div>
            </form>
          )}

          {mode === "forgot" && (
            <form
              id="auth-panel-forgot"
              className="auth-portal-form"
              onSubmit={submitForgot}
              noValidate
            >
              <label className="auth-field" htmlFor="portal-forgot-phone">
                <span>Бүртгэлтэй утасны дугаар</span>
                <span className="auth-control">
                  <input
                    id="portal-forgot-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="99112233"
                    maxLength={16}
                    aria-invalid={Boolean(forgot.formState.errors.phone)}
                    {...forgot.register("phone")}
                  />
                </span>
                {forgot.formState.errors.phone?.message && (
                  <span className="auth-field-error">
                    {forgot.formState.errors.phone.message}
                  </span>
                )}
              </label>
              <div className="auth-recovery-note">
                Сэргээх зааврыг бүртгэлтэй Telegram хаягт илгээнэ. Утас
                Telegram-тай холбоогүй бол эмнэлгийн админтай холбогдоно уу.
              </div>
              {message && <MessageBadge message={message} />}
              <button className="auth-submit" type="submit" disabled={submitting}>
                <span>{submitting ? "Хүсэлт илгээж байна…" : "Сэргээх хүсэлт илгээх"}</span>
                {submitting ? (
                  <span className="auth-spinner" aria-hidden="true" />
                ) : null}
              </button>
              <button
                type="button"
                className="auth-return-link"
                onClick={() => switchMode("login")}
              >
                <ArrowRight size={16} aria-hidden="true" />
                Нэвтрэх хэсэг рүү буцах
              </button>
            </form>
          )}
          {mode === "login" && (
            <>
              <div className="auth-divider">өвчтөнд зориулсан</div>
              <div className="auth-public-links">
                <Link href="/booking">Цаг авах</Link>
                <Link href="/#services">Үйлчилгээ</Link>
                <Link href="/">Нүүр хуудас</Link>
              </div>
            </>
          )}
          {mode !== "forgot" && (
            <p className="auth-switch">
              {mode === "login" ? "Бүртгэлгүй юу?" : "Бүртгэлтэй юу?"}{" "}
              <button type="button" onClick={() => switchMode(mode === "login" ? "register" : "login")}>
                {mode === "login" ? "Бүртгүүлэх" : "Нэвтрэх хэсэг рүү"}
              </button>
            </p>
          )}
        </section>
      </div>
    </main>
  );
}

function MessageBadge({ message }: { message: PortalMessage }) {
  const Icon =
    message.kind === "success"
      ? CheckCircle2
      : message.kind === "pending"
        ? ShieldCheck
        : CircleAlert;
  return (
    <div
      className={`auth-message auth-message-${message.kind}`}
      role={message.kind === "error" ? "alert" : "status"}
      aria-live={message.kind === "error" ? "assertive" : "polite"}
    >
      <Icon size={18} aria-hidden="true" />
      <span>
        <strong>{message.title}</strong>
        {message.detail && <span>{message.detail}</span>}
      </span>
    </div>
  );
}
