"use client";
import ReceptionWorkspace from "./reception";
import { useMessage } from "./ui";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Activity,
  ArrowDownToLine,
  ArrowUpRight,
  CalendarDays,
  BellRing,
  Check,
  CreditCard,
  Download,
  FileText,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Stethoscope,
  Trash2,
  TrendingUp,
  Upload,
  Users,
  Wallet,
} from "lucide-react";
import { canVisitSection, useUser } from "./shell";
import {
  Feedback,
  LoadingSkeleton,
  Pagination,
  useResource,
  useModalGuard,
} from "./ui";
import {
  InteractiveOdontogram,
  type OdontogramState,
  type SurfaceCondition,
} from "../components/interactive-odontogram";
import Employees from "./employees";
import { patientFields } from "./patient-fields";
import Profile from "./profile";
import BrandLoader from "../components/brand-loader";
import RoleHome from "./role-home";
import DoctorHome from "./doctor-home";
import RosterCalendar from "./roster-calendar";
import { patientAge } from "@/lib/patient-demographics";
import { GENERAL_APPOINTMENT_LABEL, serviceLabel } from "@/lib/booking-rules";
import { doctorStatusTransitions } from "@/lib/appointment-rules";
import ScheduleForm from "./schedule-form";
import DoctorDetail from "./doctor-detail";
import SettingsPanel from "./settings-panel";
import ServicesManager from "./services-manager";
import { leaveKindNames, leaveStatusNames } from "@/lib/work-schedule";
import {
  api,
  Badge,
  Empty,
  EntityForm,
  Modal,
  Money,
  type Entity,
  type Field,
} from "./ui";
import {
  methodNames,
  money,
  roleNames,
  statusNames,
  today,
  dateSchema,
  clinicTimestamp,
  type Role,
} from "@/lib/domain";

type Options = { services: Entity[]; doctors: Entity[] };
type Dashboard = {
  revenue?: number;
  expense?: number;
  net?: number;
  charges?: number;
  balance?: number;
  appointmentCount: number;
  patientCount: number;
  statuses: Record<string, number>;
  methods?: Record<string, number>;
  byDoctor?: { name: string; count: number }[];
  byService?: {
    id: string;
    name: string;
    count: number;
    completed: number;
    treatments: number;
    charges: number;
    revenue: number;
  }[];
  monthly?: { label: string; income: number; expense: number }[];
  cashSessions?: {
    id: string;
    receptionistName: string;
    openingCash: number;
    actualCash?: number | null;
    expectedCash?: number | null;
    discrepancy?: number | null;
    explanation?: string;
    openedAt: string;
    closedAt?: string | null;
  }[];
};
const titles: Record<string, { title: string; subtitle: string }> = {
  dashboard: {
    title: "Хяналтын самбар",
    subtitle: "Эмнэлгийн өнөөгийн үзүүлэлт, өдөр тутмын ажлын тойм.",
  },
  appointments: {
    title: "Цаг захиалга",
    subtitle: "Өвчтөний цаг товлол, төлөв болон давтан үзлэг.",
  },
  calendar: {
    title: "Календарь",
    subtitle: "Өдөр, долоо хоног, сараар цаг товлолоо харах.",
  },
  patients: {
    title: "Өвчтөний бүртгэл",
    subtitle: "Мэдээллийн карт, үзлэгийн түүх, давтан захиалга.",
  },
  treatments: {
    title: "Шүдний схем, эмчилгээ",
    subtitle: "Онош, FDI шүдний дугаар, эмчилгээний нэгдсэн бүртгэл.",
  },
  services: {
    title: "Үйлчилгээ",
    subtitle:
      "Ангилал, үнэ, үргэлжлэх хугацаа болон нүүр хуудсанд харагдах үйлчилгээ.",
  },
  doctors: {
    title: "Эмч нар",
    subtitle: "Эмчийн мэргэжил, танилцуулга болон мэдээлэл.",
  },
  schedules: {
    title: "Ажлын хуваарь",
    subtitle: "Эмч бүрийн долоо хоногийн тогтмол ажлын цаг.",
  },
  leaves: {
    title: "Хуваарийн хүсэлт, чөлөө",
    subtitle: "Ажиллах өдөр, цаг болон чөлөөний хүсэлтийг админ батална.",
  },
  payments: {
    title: "Касс, төлбөр",
    subtitle: "Дотоод төлбөрийн бүртгэл. Банкны гүйлгээ үүсгэхгүй.",
  },
  expenses: {
    title: "Зардлын бүртгэл",
    subtitle: "Эмнэлгийн үйл ажиллагааны зардлаа ангиллаар хянах.",
  },
  inventory: {
    title: "Бараа материал",
    subtitle: "Үлдэгдэл, доод нөөц, нийлүүлэгч болон барааны хөдөлгөөн.",
  },
  documents: {
    title: "Баримт, зөвшөөрөл",
    subtitle: "Өвчтөний маягт, зөвшөөрлийн текст, хэвлэх баримт.",
  },
  reports: {
    title: "Санхүү, үйл ажиллагааны тайлан",
    subtitle: "Сар, жил, бүх хугацааны дүнг Excel болон PDF-ээр татах.",
  },
  finance: {
    title: "Санхүү, кассын аудит",
    subtitle: "Орлого, төлбөр, кассын ээлжийн тооцоог хянана.",
  },
  users: {
    title: "Ажилтан, эрх",
    subtitle: "Эмч, ресепшн, админы данс болон идэвхтэй төлөв.",
  },
  settings: {
    title: "Эмнэлгийн тохиргоо",
    subtitle: "Нүүр хуудсанд харагдах холбоо барих мэдээлэл.",
  },
  audit: {
    title: "Үйлдлийн түүх",
    subtitle: "Мэдээлэл үүсгэсэн, өөрчилсөн, устгасан болон экспортолсон түүх.",
  },
};
const roleTitles: Partial<
  Record<Role, Record<string, { title: string; subtitle: string }>>
> = {
  DOCTOR: {
    calendar: {
      title: "Миний хуанли",
      subtitle: "Үзлэгийн цагаа өдөр, 7 хоног, сараар төлөвлөнө.",
    },
    patients: {
      title: "Өвчтөний карт & Одонтограм",
      subtitle: "Өвчтөний түүх, оношилгоо болон шүдний схемийг хөтөлнө.",
    },
    treatments: {
      title: "Эмчилгээ бүртгэх",
      subtitle: "Онош, шүдний дугаар, эмчилгээний явцыг бүртгэнэ.",
    },
    schedules: {
      title: "Ажлын цаг & Чөлөө",
      subtitle: "Ажлын хуваарь болон чөлөөний хүсэлтээ хянана.",
    },
    leaves: {
      title: "Ажлын цаг & Чөлөө",
      subtitle: "Ажлын хуваарь болон чөлөөний хүсэлтээ хянана.",
    },
  },
  ADMIN: {
    reports: {
      title: "Тайлан & Аналитик",
      subtitle: "Орлого, үйлчилгээ, эмчийн ачааллыг хугацаагаар шинжилнэ.",
    },
    calendar: {
      title: "Эмч & Өрөөний хуанли",
      subtitle: "Эмчийн үзлэг, өрөөний ашиглалт болон хуваарийг хянана.",
    },
    patients: {
      title: "Нэгдсэн өвчтөний лавлах",
      subtitle: "Эмнэлгийн өвчтөний бүртгэл, үзлэгийн мэдээллийг хянана.",
    },
    treatments: {
      title: "Эмчилгээний хяналт",
      subtitle: "Эмч нарын эмчилгээний бүртгэл, явцыг нягтална.",
    },
    finance: {
      title: "Санхүү & Кассын аудит",
      subtitle: "Орлого, төлбөр, кассын ээлжийн зөрүүг шалгана.",
    },
    inventory: {
      title: "Бараа материал & BOM",
      subtitle: "Үлдэгдэл, доод нөөц, эмчилгээний материалын зарцуулалтыг хянана.",
    },
    settings: {
      title: "Тохиргоо & Эрх",
      subtitle: "Эмнэлгийн систем, ажилтны бүртгэл болон хандах эрхийг удирдана.",
    },
  },
};
const weekdayNames = [
  "Ням",
  "Даваа",
  "Мягмар",
  "Лхагва",
  "Пүрэв",
  "Баасан",
  "Бямба",
];
const option = (items: Entity[]) =>
  items.map((i) => ({ value: i.id, label: i.name || i.id }));
const required = (
  key: string,
  label: string,
  type: Field["type"] = "text",
): Field => ({ key, label, type, required: true });
function fieldsFor(
  module: string,
  options: Options,
  doctorId?: string,
): Field[] {
  const doctor: Field = {
    ...required("doctorId", "Эмч", "select"),
    options: option(options.doctors),
    default: doctorId,
  };
  const service: Field = {
    ...required("serviceId", "Үйлчилгээ", "select"),
    options: option(options.services),
  };
  const patient: Field = required("patientId", "Өвчтөн", "patient");
  const note: Field = { key: "note", label: "Тэмдэглэл", type: "textarea" };
  switch (module) {
    case "services":
      return [
        {
          key: "sortOrder",
          label: "Харагдах эрэмбэ",
          type: "number",
          min: 0,
          max: 100000,
          default: 0,
          hint: "Бага тоотой үйлчилгээ эхэнд харагдана.",
        },
        required("name", "Үйлчилгээний нэр"),
        required("category", "Ангилал"),
        { ...required("price", "Үнэ (₮)", "number"), min: 0, default: 0 },
        {
          ...required("duration", "Хугацаа (минут)", "number"),
          min: 5,
          max: 480,
          default: 30,
          hint: "5–480 минут, 5-д хуваагддаг. Цаг захиалгад үйлчилгээ сонговол энэ хугацаагаар тооцно.",
        },
        {
          key: "doctorIds",
          label: "Үйлчилгээ авах боломжтой эмч",
          type: "multiselect",
          options: option(options.doctors),
          hint: "Хоосон бол бүх идэвхтэй эмч.",
        },
        { key: "description", label: "Тайлбар", type: "textarea" },
        {
          key: "imageUrl",
          label: "Үйлчилгээний зураг",
          type: "image",
          imagePurpose: "services",
        },
        { key: "active", label: "Идэвхтэй", type: "checkbox" },
      ];
    case "patients":
      return patientFields(true);
    case "doctors":
      return [
        {
          key: "sortOrder",
          label: "Харагдах эрэмбэ",
          type: "number",
          min: 0,
          max: 100000,
          default: 0,
          hint: "Бага тоотой эмч эхэнд харагдана.",
        },
        required("name", "Эмчийн нэр"),
        required("specialty", "Мэргэжил"),
        {
          key: "imageUrl",
          label: "Эмчийн зураг",
          type: "image",
          imagePurpose: "doctors",
        },
        { key: "telegramChatId", label: "Telegram Chat ID" },
        { key: "bio", label: "Танилцуулга", type: "textarea" },
        { key: "active", label: "Идэвхтэй", type: "checkbox" },
      ];
    case "schedules":
      return [
        doctor,
        {
          key: "weekday",
          label: "Гараг",
          type: "select",
          required: true,
          options: weekdayNames.map((label, i) => ({
            value: String(i),
            label,
          })),
        },
        { ...required("startTime", "Эхлэх цаг", "time"), default: "09:00" },
        { ...required("endTime", "Дуусах цаг", "time"), default: "19:00" },
      ];
    case "leaves":
      return [
        doctor,
        {
          key: "kind",
          label: "Чөлөө / өөрчлөлтийн төрөл",
          type: "select",
          required: true,
          default: "BLOCKED_RANGE",
          options: Object.entries(leaveKindNames).map(([value, label]) => ({
            value,
            label,
          })),
          hint: "Бүтэн өдрийн чөлөө нь бүх өдрийг хаана. Тусгай цаг нь зөвхөн сонгосон өдрийн ажиллах цагийг солино. Эмчийн хүсэлтийг админ батална.",
        },
        { ...required("date", "Өдөр", "date"), default: today() },
        { ...required("startTime", "Эхлэх цаг", "time"), default: "00:00" },
        { ...required("endTime", "Дуусах цаг", "time"), default: "23:59" },
        required("reason", "Шалтгаан"),
      ];
    case "treatments":
      return [
        patient,
        doctor,
        service,
        { ...required("date", "Огноо", "date"), default: today() },
        {
          key: "tooth",
          label: "Шүдний FDI дугаар",
          type: "teeth",
        },
        required("diagnosis", "Онош"),
        {
          key: "procedure",
          label: "Хийсэн эмчилгээ",
          type: "textarea",
          required: true,
        },
        {
          ...required("amount", "Эмчилгээний дүн (₮)", "number"),
          min: 0,
          default: 0,
        },
        note,
      ];
    case "payments":
      return [
        patient,
        { ...required("amount", "Төлбөрийн дүн (₮)", "number"), min: 1 },
        {
          key: "method",
          label: "Төлбөрийн хэлбэр",
          type: "select",
          required: true,
          options: Object.entries(methodNames).map(([value, label]) => ({
            value,
            label,
          })),
        },
        { ...required("date", "Огноо", "date"), default: today() },
        note,
      ];
    case "expenses":
      return [
        required("title", "Зардлын нэр"),
        required("category", "Ангилал"),
        { ...required("amount", "Дүн (₮)", "number"), min: 1 },
        { ...required("date", "Огноо", "date"), default: today() },
        note,
      ];
    case "inventory":
      return [
        required("name", "Барааны нэр"),
        required("sku", "Барааны код"),
        { ...required("unit", "Хэмжих нэгж"), default: "ш" },
        { ...required("minimum", "Доод нөөц", "number"), min: 0, default: 5 },
        { key: "supplier", label: "Нийлүүлэгч" },
      ];
    case "movements":
      return [
        {
          ...required(
            "quantity",
            "Тоо хэмжээ (+ орлого / − зарлага)",
            "number",
          ),
          hint: "Жишээ: 10 бол нэмнэ, -3 бол хасна.",
        },
        required("reason", "Хөдөлгөөний шалтгаан"),
      ];
    case "documents":
      return [
        patient,
        required("title", "Баримтын нэр"),
        {
          key: "type",
          label: "Төрөл",
          type: "select",
          required: true,
          options: [
            { value: "CONSENT", label: "Зөвшөөрлийн маягт" },
            { value: "NOTE", label: "Тэмдэглэл" },
            { value: "REFERRAL", label: "Илгээх бичиг" },
          ],
        },
        { ...required("content", "Баримтын агуулга", "textarea") },
        {
          key: "consentName",
          label: "Зөвшөөрөл өгсөн хүний нэр",
          hint: "Цахим гарын үсэг биш. Хэвлэсний дараа гарын үсэг зурна.",
        },
      ];
    default:
      return [];
  }
}

export function ErpWorkspace() {
  const { section } = useParams<{ section?: string[] }>();
  const sectionName = section?.[0] || "dashboard";
  // All sections share a catch-all route. Follow the current router params,
  // and give each section its own filters, forms and pending data requests.
  return <WorkspaceSection key={sectionName} module={sectionName} />;
}

function WorkspaceSection({ module }: { module: string }) {
  const user = useUser();
  if (!canVisitSection(user, module))
    return <Feedback>Энэ хэсэгт хандах эрхгүй байна.</Feedback>;
  // Front-desk pages run in the reception workspace, also for an admin
  // covering reception (reception mode, or opening those pages directly).
  const frontDeskOnly = ["visits", "transactions", "receivables", "notifications"];
  if (user.role === "RECEPTION" || frontDeskOnly.includes(module))
    return <Suspense fallback={<BrandLoader />}><ReceptionWorkspace module={module} /></Suspense>;
  if (user.role === "DOCTOR" && module === "dashboard") return <DoctorHome />;
  if (module === "profile") return <Profile />;
  if (module === "users") return <Employees />;
  if (module === "settings") return <SettingsPanel />;
  return (
    <>
      <Suspense fallback={<BrandLoader />}>
        <StandardWorkspace module={module} />
      </Suspense>
    </>
  );
}
function StandardWorkspace({ module }: { module: string }) {
  const query = useSearchParams();
  const target =
    module === "calendar" ? query.get("date") : module === "patients" ? query.get("patient") : null;
  return (
    <WorkspaceData key={`${module}:${query.get("q") || ""}:${target || ""}`} module={module} />
  );
}
function WorkspaceData({ module }: { module: string }) {
  const user = useUser();
  const urlParams = useSearchParams();
  const [search, setSearch] = useState(urlParams.get("q") || "");
  const [period, setPeriod] = useState(
    module === "dashboard" ? "month" : "all",
  );
  const [year, setYear] = useState(today().slice(0, 4));
  const [month, setMonth] = useState(today().slice(5, 7));
  const [page, setPage] = useState(1);
  const [calendarDate, setCalendarDate] = useState(
    () => dateSchema.safeParse(urlParams.get("date")).data ?? today(),
  );
  const [calendarMode, setCalendarMode] = useState("day");
  const [calendarDisplay, setCalendarDisplay] = useState<"calendar" | "list">("calendar");
  const [status, setStatus] = useState("");
  const [reportService, setReportService] = useState("");
  const [items, setItems] = useState<Entity[]>([]);
  const [total, setTotal] = useState<number | undefined>();
  const [data, setData] = useState<Dashboard | null>(null);
  const [options, setOptions] = useState<Options>({
    services: [],
    doctors: [],
  });
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [optionsError, setOptionsError] = useState("");
  const [optionsLoading, setOptionsLoading] = useState(true);
  const request = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(true);
  const [validating, setValidating] = useState(false);
  const [version, setVersion] = useState(0);
  const [toast, setToast] = useMessage();
  const [pendingRowId, setPendingRowId] = useState<string | null>(null);
  const [reminderSendingId, setReminderSendingId] = useState<string | null>(
    null,
  );
  const [form, setForm] = useState<{
    resource: string;
    item?: Entity;
    initial?: Record<string, unknown>;
  } | null>(null);
  const [confirmation, setConfirmation] = useState<{
    item: Entity;
    kind: "delete" | "void";
  } | null>(null);
  const [patientId, setPatientId] = useState<string | null>(() => {
    const id = urlParams.get("patient");
    return module === "patients" && id && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
  });
  const {
    data: patient,
    error: patientError,
    retry: retryPatient,
  } = useResource<Entity>(patientId ? `/api/erp/patients/${patientId}` : null);
  const [document, setDocument] = useState<Entity | null>(null);
  const [doctorDetailId, setDoctorDetailId] = useState<string | null>(null);
  useEffect(() => {
    if (!["schedules", "leaves", "calendar"].includes(module)) return;
    const refresh = () => setVersion((v) => v + 1);
    window.addEventListener("bb-roster-update", refresh);
    return () => window.removeEventListener("bb-roster-update", refresh);
  }, [module]);
  useEffect(() => {
    const controller = new AbortController();
    api<Options>("/api/erp/options", "GET", undefined, controller.signal)
      .then((value) => {
        setOptions(value);
        setOptionsError("");
      })
      .catch((e) => {
        if (!controller.signal.aborted) setOptionsError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setOptionsLoading(false);
      });
    return () => controller.abort();
  }, [version]);
  const params = useMemo(() => {
    const q = new URLSearchParams({
      q: search,
      page: String(page),
      period,
      year,
      month,
    });
    if (status) q.set("status", status);
    // Doctor mode (incl. an admin who also works as a doctor): own data only.
    if (user.role === "DOCTOR" && ["calendar", "appointments", "dashboard"].includes(module))
      q.set("doctorId", "me");
    if (module === "reports" && reportService)
      q.set("serviceId", reportService);
    if (module === "calendar") {
      q.set("view", "calendar");
      q.set("period", "all");
      const selected = new Date(`${calendarDate}T12:00:00Z`);
      let from = calendarDate,
        to = calendarDate;
      if (calendarMode === "week") {
        selected.setUTCDate(
          selected.getUTCDate() - ((selected.getUTCDay() + 6) % 7),
        );
        from = selected.toISOString().slice(0, 10);
        selected.setUTCDate(selected.getUTCDate() + 6);
        to = selected.toISOString().slice(0, 10);
      } else if (calendarMode === "month") {
        from = `${calendarDate.slice(0, 7)}-01`;
        to = `${calendarDate.slice(0, 7)}-${new Date(Number(calendarDate.slice(0, 4)), Number(calendarDate.slice(5, 7)), 0).getDate()}`;
      }
      q.set("from", from);
      q.set("to", to);
    }
    return q;
  }, [
    search,
    page,
    period,
    year,
    month,
    module,
    calendarDate,
    calendarMode,
    status,
    reportService,
  ]);
  const [prevModule, setPrevModule] = useState(module);
  if (prevModule !== module) {
    setPrevModule(module);
    setItems([]);
    setData(null);
    setLoading(true);
  }
  const load = useCallback(async () => {
    // The admin dashboard loads its own data (AdminDashboard).
    if (module === "dashboard" && user.role === "ADMIN") {
      setLoading(false);
      return;
    }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading((prev) => (!items.length && !data ? true : false));
    setValidating(true);
    setError("");
    try {
      const apiEndpoint =
        module === "calendar"
          ? "appointments"
          : module === "finance"
            ? "reports"
            : module;
      const response = await api<
        { items?: Entity[]; total?: number } & Dashboard
      >(
        `/api/erp/${apiEndpoint}?${params}`,
        "GET",
        undefined,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (module === "dashboard" || module === "reports" || module === "finance")
        setData(response);
      else {
        setItems(response.items || []);
        setTotal(response.total);
      }
    } catch (e) {
      if (!controller.signal.aborted)
        setError(e instanceof Error ? e.message : "Алдаа гарлаа.");
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        setValidating(false);
      }
    }
  }, [module, params, items.length, data]);
  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 200);
    return () => {
      clearTimeout(timer);
      request.current?.abort();
    };
  }, [load, version]);
  const canCreate =
    user.role === "ADMIN"
      ? !["dashboard", "reports", "settings", "audit"].includes(module)
      : user.role === "RECEPTION"
        ? [
            "appointments",
            "calendar",
            "patients",
            "payments",
            "documents",
          ].includes(module)
        : ["leaves", "treatments", "documents"].includes(module);
  const canEdit =
    user.role === "ADMIN"
      ? [
          "patients",
          "services",
          "doctors",
          "users",
          "inventory",
          "expenses",
          "treatments",
          "schedules",
          "leaves",
        ].includes(module)
      : user.role === "RECEPTION"
        ? module === "patients"
        : ["leaves"].includes(module);
  const canDelete =
    user.role === "ADMIN"
      ? [
          "patients",
          "services",
          "doctors",
          "inventory",
          "expenses",
          "treatments",
          "documents",
          "schedules",
          "leaves",
        ].includes(module)
      : user.role === "DOCTOR" && module === "leaves";
  const saved = () => {
    setForm(null);
    setVersion((v) => v + 1);
    setToast("Амжилттай хадгаллаа.");
  };
  function remove(item: Entity) {
    setConfirmation({ item, kind: "delete" });
  }
  async function changeStatus(item: Entity, value: string) {
    if (pendingRowId) return;
    setPendingRowId(item.id);
    setActionError("");
    const prevItems = items;
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, status: value } : i)),
    );
    try {
      await api(`/api/erp/appointments/${item.id}`, "PATCH", { status: value });
      setVersion((v) => v + 1);
    } catch (e) {
      setItems(prevItems);
      setActionError((e as Error).message);
    } finally {
      setPendingRowId(null);
    }
  }
  async function reviewLeave(item: Entity, status: "APPROVED" | "REJECTED") {
    if (pendingRowId) return;
    setPendingRowId(item.id);
    setActionError("");
    try {
      await api(`/api/erp/leave-review/${item.id}`, "POST", { status });
      setToast(
        status === "APPROVED" ? "Хүсэлт батлагдлаа." : "Хүсэлтэд татгалзлаа.",
      );
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setPendingRowId(null);
    }
  }
  function showPatient(id: string) {
    setPatientId(id);
  }
  const create = () =>
    setForm({
      resource: module === "calendar" ? "appointments" : module,
      initial:
        module === "payments"
          ? { idempotencyKey: crypto.randomUUID() }
          : undefined,
    });
  const exports = (
    <>
      <a className="erp-secondary" href={`/api/export/excel?${params}`}>
        <ArrowDownToLine size={16} />
        Excel
      </a>
      <a className="erp-primary" href={`/api/export/pdf?${params}`}>
        <FileText size={16} />
        PDF татах
      </a>
    </>
  );
  const title = roleTitles[user.role]?.[module] ?? titles[module];
  if (module === "schedules")
    return (
      <>
        <div className="workspace-heading">
          <div>
            <p className="erp-kicker">BB DENTAL · АЖЛЫН ОРЧИН</p>
            <h1>{title.title}</h1>
            <p>{title.subtitle}</p>
          </div>
        </div>
        <RosterCalendar />
      </>
    );
  const removalLabel = [
    "services",
    "doctors",
    "patients",
    "inventory",
  ].includes(module)
    ? "Идэвхгүй болгох"
    : "Устгах";
  return (
    <>
      <div className="workspace-heading">
        <div>
          <p className="erp-kicker">
            BB DENTAL ·{" "}
            {module === "dashboard" ? "ЕРӨНХИЙ ТОЙМ" : "АЖЛЫН ОРЧИН"}
          </p>
          <h1>{title.title}</h1>
          <p>{title.subtitle}</p>
        </div>
        <div className="workspace-heading-actions">
          <button
            className="erp-icon-button"
            aria-label="Шинэчлэх"
            onClick={() => setVersion((v) => v + 1)}
          >
            <RefreshCw size={18} />
          </button>
          {module === "services" && user.role === "ADMIN" && (
            <>
              <a
                href="/api/export/tariff"
                className="erp-secondary"
                download
                title="Үнийн тарифыг Excel (.xlsx) файлаар татах"
              >
                <Download size={16} />
                Тариф татах (Excel)
              </a>
              <label
                className="erp-secondary"
                style={{ cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "6px" }}
                title="Excel (.xlsx) файлаас тариф шинэчлэх"
              >
                <Upload size={16} />
                Тариф оруулах (.xlsx)
                <input
                  type="file"
                  accept=".xlsx"
                  style={{ display: "none" }}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const fd = new FormData();
                    fd.append("file", file);
                    try {
                      const res = await fetch("/api/erp/tariff/import", {
                        method: "POST",
                        body: fd,
                      });
                      const json = await res.json();
                      if (!res.ok) throw new Error(json.message || "Алдаа гарлаа.");
                      setToast(json.message || "Тариф амжилттай шинэчлэгдлээ.");
                      setVersion((v) => v + 1);
                    } catch (err) {
                      setActionError((err as Error).message);
                    } finally {
                      e.target.value = "";
                    }
                  }}
                />
              </label>
            </>
          )}
          {module === "reports"
            ? exports
            : canCreate && (
                <button
                  className="erp-primary"
                  disabled={optionsLoading || !!optionsError}
                  onClick={create}
                >
                  <Plus size={18} />
                  {["appointments", "calendar"].includes(module)
                    ? "Цаг товлох"
                    : "Шинээр нэмэх"}
                </button>
              )}
        </div>
      </div>
      {module === "dashboard" && <RoleHome />}
      {module === "calendar" && /^[0-9a-f-]{36}$/i.test(urlParams.get("appointment") || "") && (
        <AppointmentFocus
          id={urlParams.get("appointment")!}
          onDate={(date) => setCalendarDate(date)}
        />
      )}
      {(module === "schedules" || module === "calendar") && <RosterCalendar />}
      {module === "dashboard" && (
        <div className="greeting-strip">
          <span>
            Сайн байна уу, <strong>{user.name}</strong>{" "}
            <span className="greeting-dot">✦</span>
            <small>
              {`${today().slice(0, 4)} оны ${Number(today().slice(5, 7))}-р сарын ${Number(today().slice(8))} · ${weekdayNames[new Date(`${today()}T12:00Z`).getUTCDay()]}`}
            </small>
          </span>
          <Link href="/erp/calendar">
            Өнөөдрийн хуваарь <ArrowUpRight size={17} />
          </Link>
        </div>
      )}
      <div className="workspace-toolbar">
        {[
          "appointments",
          "calendar",
          "patients",
          "services",
          "treatments",
          "payments",
          "inventory",
        ].includes(module) && (
          <div className="workspace-search">
            <Search size={17} />
            <input
              aria-label="Бүртгэл хайх"
              placeholder="Нэр, утас, үйлчилгээ хайх…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
        )}
        {module === "reports" && (
          <label className="report-service-filter">
            Үйлчилгээ
            <select
              aria-label="Тайлангийн үйлчилгээ"
              value={reportService}
              onChange={(e) => setReportService(e.target.value)}
            >
              <option value="">Бүх үйлчилгээ</option>
              {options.services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {module === "calendar" ? (
          <div className="period-filters">
            <div className="calendar-view-toggle" role="group" aria-label="Харагдац солих" style={{ display: "inline-flex", gap: "4px" }}>
              <button
                type="button"
                className={`erp-secondary ${calendarDisplay === "calendar" ? "active" : ""}`}
                style={calendarDisplay === "calendar" ? { background: "#0d9488", color: "#ffffff", borderColor: "#0d9488" } : undefined}
                onClick={() => setCalendarDisplay("calendar")}
              >
                📅 Хуанли
              </button>
              <button
                type="button"
                className={`erp-secondary ${calendarDisplay === "list" ? "active" : ""}`}
                style={calendarDisplay === "list" ? { background: "#0d9488", color: "#ffffff", borderColor: "#0d9488" } : undefined}
                onClick={() => setCalendarDisplay("list")}
              >
                📋 Жагсаалт
              </button>
            </div>
            <input
              type="date"
              aria-label="Календарын өдөр"
              value={calendarDate}
              onChange={(e) => {
                setCalendarDate(e.target.value);
                setPage(1);
              }}
            />
            {calendarDisplay === "calendar" && (
              <select
                aria-label="Календарын харагдац"
                value={calendarMode}
                onChange={(e) => {
                  setCalendarMode(e.target.value);
                  setPage(1);
                }}
              >
                <option value="day">Өдрөөр</option>
                <option value="week">Долоо хоногоор</option>
                <option value="month">Сараар</option>
              </select>
            )}
          </div>
        ) : (
          ![
            "services",
            "doctors",
            "patients",
            "schedules",
            "leaves",
            "users",
            "inventory",
            "settings",
            "audit",
            "documents",
          ].includes(module) && (
            <div className="period-filters">
              <select
                aria-label="Хугацаа"
                value={period}
                onChange={(e) => {
                  setPeriod(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">Бүх хугацаа</option>
                <option value="month">Сараар</option>
                <option value="year">Жилээр</option>
                <option value="day">Өнөөдөр</option>
              </select>
              {["month", "year"].includes(period) && (
                <input
                  type="number"
                  aria-label="Жил"
                  value={year}
                  min={2000}
                  max={2100}
                  onChange={(e) => setYear(e.target.value)}
                />
              )}{" "}
              {period === "month" && (
                <select
                  aria-label="Сар"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                >
                  {Array.from({ length: 12 }, (_, i) => (
                    <option value={String(i + 1).padStart(2, "0")} key={i}>
                      {i + 1}-р сар
                    </option>
                  ))}
                </select>
              )}
            </div>
          )
        )}
        {["appointments", "calendar"].includes(module) && (
          <select
            className="status-filter"
            aria-label="Захиалгын төлөв"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Бүх төлөв</option>
            {Object.entries(statusNames).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        )}
      </div>
      {optionsError && (
        <Feedback retry={() => setVersion((v) => v + 1)}>
          Сонголтын мэдээлэл: {optionsError}
        </Feedback>
      )}
      {actionError && (
        <Feedback>
          {actionError}
          <button type="button" onClick={() => setActionError("")}>
            Хаах
          </button>
        </Feedback>
      )}
      {toast && (
        <div className="erp-toast" role="status">
          <Check size={17} />
          {toast}
        </div>
      )}
      {error && (
        <div className="erp-alert" role="alert">
          {error}
          <button onClick={() => setVersion((v) => v + 1)}>
            Дахин оролдох
          </button>
        </div>
      )}
      {validating && <div className="erp-revalidating-line" aria-hidden="true" />}
      {loading && !data && !items.length ? (
        <LoadingSkeleton />
      ) : !error &&
        ((module === "dashboard" && user.role !== "ADMIN") ||
          module === "reports" ||
          module === "finance") &&
        data ? (
        <DashboardView
          data={data}
          admin={user.role === "ADMIN"}
          reports={module === "reports" || module === "finance"}
        />
      ) : !error && module === "calendar" && calendarDisplay === "calendar" ? (
        <CalendarView
          items={items}
          date={calendarDate}
          mode={calendarMode}
          onPatient={showPatient}
          onBookSlot={(date, time) =>
            setForm({
              resource: "appointments",
              initial: { date, startTime: time },
            })
          }
        />
      ) : module === "dashboard" && user.role === "ADMIN" ? null : module === "services" && user.role === "ADMIN" ? (
        <ServicesManager
          version={version}
          onEdit={(item) => setForm({ resource: "services", item })}
          onCreate={() => setForm({ resource: "services" })}
        />
      ) : (
        !error && (
          <div className="erp-panel data-panel">
            <div className="data-panel-header">
              <h2>{title.title}</h2>
              <span>
                {total !== undefined
                  ? `${total} бүртгэл`
                  : `${items.length} бүртгэл энэ хуудсанд`}
              </span>
            </div>
            {items.length === 0 ? (
              <Empty />
            ) : (
              <div
                className="erp-table-wrap"
                role="region"
                aria-label="Бүртгэлийн хүснэгт · хажуу тийш гүйлгэх"
                tabIndex={0}
              >
                <table className="erp-table">
                  <thead>
                    <tr>
                      {columns(module).map((c) => (
                        <th scope="col" key={c}>
                          {c}
                        </th>
                      ))}
                      <th scope="col" className="actions-heading">
                        Үйлдэл
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr key={item.id || item.key}>
                        {cells(module, item, showPatient).map((cell, i) => (
                          <td key={i}>{cell}</td>
                        ))}
                        <td>
                          <div
                            className="row-actions"
                            role="group"
                            aria-label={`${item.name || item.patient?.name || item.id} · үйлдлүүд`}
                            aria-busy={pendingRowId === item.id || undefined}
                          >
                            {(module === "appointments" ||
                              (module === "calendar" && user.role === "DOCTOR")) && (
                              <>
                                <select
                                  disabled={!!pendingRowId}
                                  aria-busy={
                                    pendingRowId === item.id || undefined
                                  }
                                  aria-label={`Төлөв өөрчлөх · ${item.name || item.patient?.name || item.title || item.id}`}
                                  value={item.status}
                                  onChange={(e) =>
                                    changeStatus(item, e.target.value)
                                  }
                                >
                                  {Object.entries(statusNames)
                                    .filter(
                                      ([value]) =>
                                        user.role !== "DOCTOR" ||
                                        value === item.status ||
                                        doctorStatusTransitions[String(item.status)]?.includes(value),
                                    )
                                    .map(([value, label]) => (
                                      <option value={value} key={value}>
                                        {label}
                                      </option>
                                    ))}
                                </select>
                                {user.role !== "DOCTOR" && (
                                  <button
                                    title="Давтан цаг"
                                    aria-label={`Давтан цаг · ${item.name || item.patient?.name || item.title || item.id}`}
                                    onClick={() =>
                                      setForm({
                                        resource: "appointments",
                                        initial: {
                                          patientId: item.patientId,
                                          name: item.patient?.name,
                                          phone: item.patient?.phone,
                                          doctorId: item.doctorId,
                                          serviceId: item.serviceId,
                                          repeatOfId: item.id,
                                        },
                                      })
                                    }
                                  >
                                    <CalendarDays size={17} />
                                  </button>
                                )}
                              </>
                            )}
                            {module === "calendar" && user.role === "DOCTOR" && (
                              <>
                                <button
                                  title="Цаг шилжүүлэх"
                                  aria-label={`Цаг шилжүүлэх · ${item.patient?.name || item.id}`}
                                  disabled={["COMPLETED", "CANCELLED", "NO_SHOW"].includes(String(item.status))}
                                  onClick={() =>
                                    setForm({
                                      resource: "reschedule",
                                      initial: {
                                        id: item.id,
                                        patientId: item.patientId,
                                        name: item.patient?.name,
                                        phone: item.patient?.phone,
                                        doctorId: item.doctorId,
                                        serviceId: item.serviceId,
                                        date: item.date,
                                      },
                                    })
                                  }
                                >
                                  <Pencil size={16} />
                                </button>
                                <button
                                  title="Тэмдэглэл"
                                  aria-label={`Тэмдэглэл нэмэх · ${item.patient?.name || item.id}`}
                                  onClick={() => setForm({ resource: "appointment-note", item })}
                                >
                                  <FileText size={16} />
                                </button>
                              </>
                            )}
                            {module === "appointments" &&
                              user.role !== "DOCTOR" && (
                                <>
                                  <button
                                    title="Цаг шилжүүлэх"
                                    aria-label={`Цаг шилжүүлэх · ${item.name || item.patient?.name || item.title || item.id}`}
                                    onClick={() =>
                                      setForm({
                                        resource: "reschedule",
                                        initial: {
                                          id: item.id,
                                          patientId: item.patientId,
                                          name: item.patient?.name,
                                          phone: item.patient?.phone,
                                          doctorId: item.doctorId,
                                          serviceId: item.serviceId,
                                          date: item.date,
                                        },
                                      })
                                    }
                                  >
                                    <Pencil size={16} />
                                  </button>
                                  <button
                                    title="Төлбөр бүртгэх"
                                    aria-label={`Төлбөр бүртгэх · ${item.name || item.patient?.name || item.title || item.id}`}
                                    onClick={() =>
                                      setForm({
                                        resource: "payments",
                                        initial: {
                                          patientId: item.patientId,
                                          appointmentId: item.id,
                                          amount: item.service?.price,
                                          idempotencyKey: crypto.randomUUID(),
                                        },
                                      })
                                    }
                                  >
                                    <CreditCard size={17} />
                                  </button>
                                </>
                              )}
                            {module === "appointments" &&
                              user.role !== "RECEPTION" && (
                                <button
                                  title="Эмчилгээ бүртгэх"
                                  aria-label={`Эмчилгээ бүртгэх · ${item.name || item.patient?.name || item.title || item.id}`}
                                  onClick={() =>
                                    setForm({
                                      resource: "treatments",
                                      initial: {
                                        patientId: item.patientId,
                                        doctorId: item.doctorId,
                                        serviceId: item.serviceId,
                                        appointmentId: item.id,
                                        amount: item.service?.price,
                                      },
                                    })
                                  }
                                >
                                  <Stethoscope size={17} />
                                </button>
                              )}
                            {module === "patients" && (
                              <>
                                <button
                                  title="Карт харах"
                                  aria-label={`Карт харах · ${item.name || item.patient?.name || item.title || item.id}`}
                                  onClick={() => showPatient(item.id)}
                                >
                                  <FileText size={17} />
                                </button>
                                {user.role !== "DOCTOR" && (
                                  <button
                                    title="Цаг товлох"
                                    aria-label={`Цаг товлох · ${item.name || item.patient?.name || item.title || item.id}`}
                                    onClick={() =>
                                      setForm({
                                        resource: "appointments",
                                        initial: {
                                          patientId: item.id,
                                          name: item.name,
                                          phone: item.phone,
                                        },
                                      })
                                    }
                                  >
                                    <CalendarDays size={17} />
                                  </button>
                                )}
                              </>
                            )}
                            {module === "documents" && (
                              <>
                                <button
                                  title="Баримт харах"
                                  aria-label={`Баримт харах · ${item.name || item.patient?.name || item.title || item.id}`}
                                  onClick={() => setDocument(item)}
                                >
                                  <FileText size={17} />
                                </button>
                                <a
                                  title="PDF татах"
                                  href={`/api/export/document?id=${item.id}`}
                                >
                                  <Download size={17} />
                                </a>
                              </>
                            )}
                            {module === "inventory" &&
                              user.role === "ADMIN" && (
                                <button
                                  title="Барааны хөдөлгөөн"
                                  aria-label={`Барааны хөдөлгөөн · ${item.name || item.patient?.name || item.title || item.id}`}
                                  onClick={() =>
                                    setForm({
                                      resource: "movements",
                                      initial: { itemId: item.id },
                                    })
                                  }
                                >
                                  <Plus size={17} />
                                </button>
                              )}
                            {module === "payments" &&
                              user.role === "ADMIN" &&
                              !item.voidedAt && (
                                <button
                                  title="Төлбөр хүчингүй болгох"
                                  aria-label={`Төлбөр хүчингүй болгох · ${item.patient?.name || item.id}`}
                                  onClick={() =>
                                    setConfirmation({ item, kind: "void" })
                                  }
                                >
                                  <Trash2 size={17} />
                                </button>
                              )}
                            {module === "doctors" &&
                              user.role !== "RECEPTION" && (
                                <button
                                  title="Telegram турших"
                                  aria-label={`Telegram турших · ${item.name || item.patient?.name || item.title || item.id}`}
                                  onClick={async () => {
                                    try {
                                      await api(
                                        `/api/erp/telegram-test/${item.id}`,
                                        "POST",
                                        {},
                                      );
                                      setToast("Telegram мэдэгдэл илгээгдлээ.");
                                    } catch (e) {
                                      setActionError((e as Error).message);
                                    }
                                  }}
                                >
                                  <ArrowUpRight size={17} />
                                </button>
                              )}
                            {module === "appointments" &&
                              user.role !== "RECEPTION" &&
                              item.date! >= today() &&
                              ["PENDING", "CONFIRMED", "ARRIVED"].includes(
                                item.status || "",
                              ) && (
                                <button
                                  title="Эмчид Telegram сануулга илгээх"
                                  aria-label={`Эмчид Telegram сануулга илгээх · ${item.name || item.patient?.name || item.title || item.id}`}
                                  disabled={reminderSendingId !== null}
                                  onClick={async () => {
                                    setReminderSendingId(item.id);
                                    try {
                                      await api(
                                        `/api/erp/appointment-reminder/${item.id}`,
                                        "POST",
                                        {},
                                      );
                                      setToast("Эмчид сануулга илгээгдлээ.");
                                    } catch (e) {
                                      setActionError((e as Error).message);
                                    } finally {
                                      setReminderSendingId(null);
                                    }
                                  }}
                                >
                                  <BellRing size={16} />
                                </button>
                              )}
                            {module === "doctors" && user.role === "ADMIN" && (
                              <button
                                title="Эмчийн дэлгэрэнгүй"
                                aria-label={`Эмчийн дэлгэрэнгүй · ${item.name || item.patient?.name || item.title || item.id}`}
                                onClick={() => setDoctorDetailId(item.id)}
                              >
                                <ArrowUpRight size={16} />
                              </button>
                            )}
                            {canEdit &&
                              !(
                                module === "leaves" &&
                                user.role === "DOCTOR" &&
                                item.status === "APPROVED"
                              ) && (
                                <button
                                  title="Засах"
                                  aria-label={`Засах · ${item.name || item.patient?.name || item.title || item.id}`}
                                  onClick={() =>
                                    setForm({ resource: module, item })
                                  }
                                >
                                  <Pencil size={16} />
                                </button>
                              )}
                            {module === "leaves" &&
                              user.role === "ADMIN" &&
                              item.status === "PENDING" && (
                                <>
                                  <button
                                    className="erp-secondary"
                                    disabled={!!pendingRowId}
                                    aria-busy={
                                      pendingRowId === item.id || undefined
                                    }
                                    onClick={() =>
                                      reviewLeave(item, "APPROVED")
                                    }
                                  >
                                    Батлах
                                  </button>
                                  <button
                                    className="erp-secondary"
                                    disabled={!!pendingRowId}
                                    aria-busy={
                                      pendingRowId === item.id || undefined
                                    }
                                    onClick={() =>
                                      reviewLeave(item, "REJECTED")
                                    }
                                  >
                                    Татгалзах
                                  </button>
                                </>
                              )}
                            {canDelete &&
                              !(
                                module === "leaves" &&
                                user.role === "DOCTOR" &&
                                item.status === "APPROVED"
                              ) && (
                                <button
                                  className="danger-action"
                                  title="Устгах / идэвхгүй болгох"
                                  aria-label={`Устгах / идэвхгүй болгох · ${item.name || item.patient?.name || item.title || item.id}`}
                                  onClick={() => remove(item)}
                                >
                                  <Trash2 size={16} />
                                </button>
                              )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pagination
              page={page}
              count={items.length}
              total={total}
              onPage={setPage}
              busy={loading}
            />
          </div>
        )
      )}
      {confirmation && (
        <Modal
          title={
            confirmation.kind === "void"
              ? "Төлбөр хүчингүй болгох"
              : removalLabel
          }
          onClose={() => setConfirmation(null)}
        >
          <p>
            {confirmation.item.name ||
              confirmation.item.patient?.name ||
              confirmation.item.title ||
              "Бүртгэл"}{" "}
            · {confirmation.kind === "void" ? "Хүчингүй болгох" : removalLabel}{" "}
            үйлдлийг баталгаажуулна уу.
          </p>
          <EntityForm
            destructive
            fields={
              confirmation.kind === "void"
                ? [
                    {
                      key: "reason",
                      label: "Хүчингүй болгох шалтгаан",
                      required: true,
                      minLength: 3,
                      maxLength: 500,
                    },
                  ]
                : []
            }
            onCancel={() => setConfirmation(null)}
            submitLabel={
              confirmation.kind === "void" ? "Хүчингүй болгох" : removalLabel
            }
            onSubmit={async (values) => {
              const targetId = confirmation.item.id;
              const prevItems = items;
              if (confirmation.kind === "delete") {
                setItems((prev) => prev.filter((i) => i.id !== targetId));
              }
              try {
                if (confirmation.kind === "void")
                  await api(
                    `/api/erp/payments/${confirmation.item.id}`,
                    "PATCH",
                    { reason: values.reason },
                  );
                else
                  await api(
                    `/api/erp/${module}/${confirmation.item.id}`,
                    "DELETE",
                  );
                setConfirmation(null);
                setVersion((v) => v + 1);
                setToast("Шинэчлэгдлээ.");
              } catch (e) {
                if (confirmation.kind === "delete") setItems(prevItems);
                setActionError((e as Error).message);
              }
            }}
          />
        </Modal>
      )}
      {doctorDetailId && (
        <Modal
          title="Эмчийн дэлгэрэнгүй"
          onClose={() => setDoctorDetailId(null)}
        >
          <DoctorDetail id={doctorDetailId} />
        </Modal>
      )}
      {form && (
        <Modal
          title={
            form.resource === "schedules"
              ? form.item
                ? "Ажлын хуваарь засах"
                : "Ажлын хуваарь нэмэх"
              : form.item
                ? form.resource === "patients"
                  ? "Өвчтөний мэдээлэл засах"
                  : "Мэдээлэл засах"
                : form.resource === "appointments"
                  ? "Үзлэгийн цаг товлох"
                  : form.resource === "patients"
                    ? "Өвчтөн бүртгэх"
                    : form.resource === "movements"
                      ? "Барааны хөдөлгөөн"
                      : "Шинэ бүртгэл"
          }
          onClose={() => setForm(null)}
        >
          {["appointments", "reschedule"].includes(form.resource) ? (
            <AppointmentForm
              options={options}
              rescheduleId={
                form.resource === "reschedule"
                  ? String(form.initial?.id)
                  : undefined
              }
              initial={form.initial}
              onCancel={() => setForm(null)}
              onSaved={saved}
            />
          ) : form.resource === "appointment-note" && form.item ? (
            <EntityForm
              fields={[{ key: "note", label: "Тэмдэглэл", type: "textarea" }]}
              initial={{ note: form.item.note || "" }}
              onCancel={() => setForm(null)}
              submitLabel="Тэмдэглэл хадгалах"
              onSubmit={async (values) => {
                await api(`/api/erp/appointments/${form.item!.id}`, "PATCH", {
                  status: form.item!.status,
                  note: String(values.note || "").slice(0, 2000),
                });
                saved();
              }}
            />
          ) : form.resource === "treatments" ? (
            <TreatmentFormModal
              options={options}
              doctorId={user.doctorId}
              initial={form.initial}
              item={form.item}
              onCancel={() => setForm(null)}
              onSaved={saved}
            />
          ) : form.resource === "schedules" ? (
            <ScheduleForm
              doctors={options.doctors}
              initial={form.item}
              onCancel={() => setForm(null)}
              onSaved={saved}
            />
          ) : (
            <EntityForm
              fields={fieldsFor(form.resource, options, user.doctorId)}
              initial={
                (form.item || form.initial) as
                  Record<string, unknown> | undefined
              }
              onCancel={() => setForm(null)}
              submitLabel={
                form.resource === "patients"
                  ? form.item
                    ? "Өөрчлөлт хадгалах"
                    : "Өвчтөн бүртгэх"
                  : undefined
              }
              onSubmit={async (values) => {
                const payload = { ...form.initial, ...values };
                if (form.resource === "payments")
                  payload.idempotencyKey ||= crypto.randomUUID();
                if (form.resource === "movements")
                  payload.itemId = form.initial?.itemId;
                if (form.resource === "treatments" && payload.tooth === "")
                  payload.tooth = null;
                await api(
                  `/api/erp/${form.resource}${form.item ? `/${form.item.id}` : ""}`,
                  form.item ? "PATCH" : "POST",
                  payload,
                );
                saved();
              }}
            />
          )}
        </Modal>
      )}
      {patientId && (
        <Modal
          title="Өвчтөний мэдээллийн карт"
          onClose={() => setPatientId(null)}
        >
          {patientError ? (
            <Feedback retry={retryPatient}>{patientError}</Feedback>
          ) : !patient ? (
            <LoadingSkeleton />
          ) : (
            <PatientCard
              key={patient.id}
              patient={patient}
              onRepeat={(a) => {
                setPatientId(null);
                setForm({
                  resource: "appointments",
                  initial: {
                    patientId: patient.id,
                    name: patient.name,
                    phone: patient.phone,
                    doctorId: a.doctorId,
                    serviceId: a.serviceId,
                    repeatOfId: a.id,
                  },
                });
              }}
              onTreatment={(tooth) => {
                setPatientId(null);
                setForm({
                  resource: "treatments",
                  initial: {
                    patientId: patient.id,
                    tooth,
                    doctorId: user.doctorId,
                  },
                });
              }}
            />
          )}
        </Modal>
      )}
      {document && (
        <Modal
          title={document.title || "Баримт"}
          onClose={() => setDocument(null)}
        >
          <div className="document-preview">
            <span>{document.patient?.name}</span>
            <p>{document.content}</p>
            <small>Зөвшөөрөл өгсөн нэр: {document.consentName || "—"}</small>
            <a
              className="erp-primary"
              href={`/api/export/document?id=${document.id}`}
            >
              <Download size={17} />
              PDF хэвлэх
            </a>
          </div>
        </Modal>
      )}
    </>
  );
}

function columns(module: string): string[] {
  switch (module) {
    case "appointments":
      return ["Өвчтөн", "Өдөр, цаг", "Үйлчилгээ", "Эмч", "Төлөв"];
    case "patients":
      return ["Өвчтөн", "Утас", "Төрсөн огноо", "Харшил"];
    case "services":
      return ["Үйлчилгээ", "Ангилал", "Үнэ", "Хугацаа", "Төлөв"];
    case "doctors":
      return ["Эмч", "Мэргэжил", "Данс", "Төлөв"];
    case "schedules":
      return ["Эмч", "Гараг", "Эхлэх", "Дуусах"];
    case "leaves":
      return ["Эмч", "Огноо", "Төрөл / цаг", "Шалтгаан", "Хяналт"];
    case "treatments":
      return ["Өвчтөн", "Огноо", "Эмч / Үйлчилгээ", "Шүд / Онош", "Дүн"];
    case "payments":
      return ["Өвчтөн", "Огноо", "Хэлбэр", "Дүн", "Төлөв"];
    case "expenses":
      return ["Зардал", "Ангилал", "Огноо", "Дүн"];
    case "inventory":
      return ["Бараа / Код", "Үлдэгдэл", "Доод нөөц", "Нийлүүлэгч"];
    case "documents":
      return ["Баримт", "Өвчтөн", "Төрөл", "Огноо"];
    case "audit":
      return ["Огноо", "Үйлдэл", "Модуль", "Бүртгэл", "Ажилтны ID"];
    default:
      return ["Нэр"];
  }
}
function cells(
  module: string,
  i: Entity,
  onPatient: (id: string) => void,
): React.ReactNode[] {
  const person = i.patient ? (
    <button
      className="patient-cell"
      onClick={() => onPatient(i.patientId || i.patient!.id)}
    >
      <span className="patient-avatar">{i.patient.name?.slice(0, 1)}</span>
      <span>
        <strong>
          {module === "appointments"
            ? i.contactName || i.patient.name
            : i.patient.name}
        </strong>
        <small>{i.patient.phone}</small>
      </span>
    </button>
  ) : null;
  const active = (
    <span
      className={`erp-badge ${i.active ? "badge-completed" : "badge-cancelled"}`}
    >
      {i.active ? "Идэвхтэй" : "Идэвхгүй"}
    </span>
  );
  switch (module) {
    case "appointments":
      return [
        <span key="person">
          {person}
          {i.guardianName && (
            <small>
              Асран хамгаалагч: {i.guardianName} · {i.guardianPhone}
            </small>
          )}
          {i.note && (
            <small className="appointment-symptom">Зовиур: {i.note}</small>
          )}
        </span>,
        <span key="date">
          <strong>{i.date}</strong>
          <small>
            {i.startTime}–{i.endTime}
          </small>
        </span>,
        serviceLabel(i.service),
        i.doctor?.name,
        <Badge key="status" value={i.status || ""} />,
      ];
    case "patients":
      return [
        <button
          key="name"
          className="patient-cell"
          onClick={() => onPatient(i.id)}
        >
          <span className="patient-avatar">{i.name?.slice(0, 1)}</span>
          <strong>{i.name}</strong>
        </button>,
        i.phone,
        i.birthDate || "—",
        i.allergies || "—",
      ];
    case "services":
      return [
        <strong key="name">{i.name}</strong>,
        <span className="category-tag" key="cat">
          {i.category}
        </span>,
        <Money key="price" value={i.price || 0} />,
        `${i.duration} мин`,
        active,
      ];
    case "doctors":
      return [
        <strong key="name">{i.name}</strong>,
        i.specialty,
        i.user?.phone || "Данс холбоогүй",
        active,
      ];
    case "schedules":
      return [
        i.doctor?.name,
        weekdayNames[i.weekday || 0],
        i.startTime,
        i.endTime,
      ];
    case "leaves":
      return [
        i.doctor?.name,
        i.date,
        `${leaveKindNames[i.kind || "BLOCKED_RANGE"]} · ${i.startTime}–${i.endTime}`,
        i.reason,
        leaveStatusNames[i.status || "APPROVED"],
      ];
    case "treatments":
      return [
        person,
        i.date,
        <span key="doctor">
          <strong>{i.doctor?.name}</strong>
          <small>{serviceLabel(i.service)}</small>
        </span>,
        <span key="tooth">
          <strong>{i.tooth ? `Шүд ${i.tooth}` : "—"}</strong>
          <small>{i.diagnosis}</small>
        </span>,
        <Money key="amount" value={i.amount || 0} />,
      ];
    case "payments":
      return [
        person,
        i.date,
        <span className="erp-badge" key="method">{i.methodName || methodNames[i.method || ""]}</span>,
        <Money key="amount" value={i.amount || 0} />,
        <span
          key="status"
          className={`erp-badge ${i.voidedAt ? "badge-cancelled" : "badge-completed"}`}
        >
          {i.voidedAt ? "Хүчингүй" : "Хадгалсан"}
        </span>,
      ];
    case "expenses":
      return [
        i.title,
        i.category,
        i.date,
        <Money key="amount" value={i.amount || 0} />,
      ];
    case "inventory":
      return [
        <span key="name">
          <strong>{i.name}</strong>
          <small>{i.sku}</small>
        </span>,
        <span
          key="stock"
          className={
            (i.quantity || 0) <= (i.minimum || 0) ? "stock-low erp-stock-warning" : "stock-ok"
          }
          style={(i.quantity || 0) <= (i.minimum || 0) ? { color: "#ef4444", display: "inline-flex", alignItems: "center", gap: "6px" } : undefined}
        >
          <strong>{i.quantity} {i.unit}</strong>
          {(i.quantity || 0) <= (i.minimum || 0) && (
            <span style={{ background: "#fee2e2", color: "#b91c1c", fontSize: "11px", fontWeight: 700, padding: "2px 6px", borderRadius: "4px" }}>
              ⚠️ Дуусах дөхсөн
            </span>
          )}
        </span>,
        i.minimum,
        i.supplier || "—",
      ];
    case "documents":
      return [
        i.title,
        i.patient?.name,
        (
          {
            CONSENT: "Зөвшөөрөл",
            NOTE: "Тэмдэглэл",
            REFERRAL: "Илгээх бичиг",
          } as Record<string, string>
        )[i.type || ""] || i.type,
        i.createdAt ? clinicTimestamp(i.createdAt).slice(0, 10) : "",
      ];
    case "audit":
      return [
        i.createdAt ? clinicTimestamp(i.createdAt) : "",
        i.action,
        i.entity,
        i.entityId,
        i.actorId,
      ];
    default:
      return [i.name];
  }
}

const TREATMENT_PRESETS = [
  {
    name: "Цоорлын ломбо",
    categoryMatch: "ломбо",
    diagnosis: "K02.1 - Тугалмайн цоорол",
    procedure: "Цоорлын хөндийг цэвэрлэж, пааланг сийлж ломбо тавьсан (композит)",
    note: "Одонтограмд цоорол эмчлэгдсэнээр тэмдэглэгдэв",
  },
  {
    name: "Сувгийн эмчилгээ 1-р шат",
    categoryMatch: "суваг",
    diagnosis: "K04.0 - Пульпит",
    procedure: "Хөндийг нээж, сувгийг цэвэрлэн хэлбэржүүлж, эмийн бодис тавьсан",
    note: "Дараагийн шатанд суваг ломбодно",
  },
  {
    name: "Түүш цэвэрлэгээ & Өнгөлгөө",
    categoryMatch: "цэвэрлэгээ",
    diagnosis: "K05.0 - Буйлны цочмог үрэвсэл",
    procedure: "Хэт авианы скайлераар шүдний чулуу түүж, өнгөлгөөний пастаар сойздон цэвэрлэсэн",
    note: "Амны хөндийн эрүүл ахуйн зөвлөгөө өгсөн",
  },
  {
    name: "Шүд авалт",
    categoryMatch: "авалт",
    diagnosis: "K04.7 - Цочмог буглаагүй оройн периодонтит",
    procedure: "Мэдээ алдуулалтын дор шүдийг гэмтээлгүй авч, хөндийг цэвэрлэн хөвөн тавьсан",
    note: "2 цаг юм идэж уухгүй байх зааварчилгаа өгөв",
  },
];

function TreatmentFormModal({
  options,
  doctorId,
  initial,
  item,
  onCancel,
  onSaved,
}: {
  options: Options;
  doctorId?: string;
  initial?: Record<string, unknown>;
  item?: Entity;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [formKey, setFormKey] = useState(0);
  const [currentInitial, setCurrentInitial] = useState<Record<string, unknown>>(() => ({
    ...initial,
    ...((item as Record<string, unknown>) || {}),
  }));

  const applyPreset = (preset: (typeof TREATMENT_PRESETS)[0]) => {
    const matchingService =
      options.services.find(
        (s) =>
          (s.name && s.name.toLowerCase().includes(preset.categoryMatch)) ||
          (s.category && s.category.toLowerCase().includes(preset.categoryMatch)),
      ) || options.services[0];

    setCurrentInitial((prev) => ({
      ...prev,
      ...(matchingService
        ? { serviceId: matchingService.id, amount: matchingService.price }
        : {}),
      diagnosis: preset.diagnosis,
      procedure: preset.procedure,
      note: preset.note,
    }));
    setFormKey((k) => k + 1);
  };

  return (
    <div className="treatment-modal-flow">
      <div
        className="treatment-presets-bar"
        style={{
          display: "flex",
          gap: 8,
          flexWrap: "wrap",
          marginBottom: 16,
          padding: 10,
          background: "var(--soft-surface, #f8fafc)",
          borderRadius: 12,
          border: "1px solid var(--line, #e2e8f0)",
        }}
      >
        <span
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: "var(--muted, #64748b)",
            alignSelf: "center",
          }}
        >
          Түргэн загварууд:
        </span>
        {TREATMENT_PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            className="erp-secondary"
            style={{ fontSize: 12, padding: "4px 9px", cursor: "pointer" }}
            onClick={() => applyPreset(p)}
          >
            ⚡ {p.name}
          </button>
        ))}
      </div>
      <EntityForm
        key={formKey}
        fields={fieldsFor("treatments", options, doctorId)}
        initial={currentInitial}
        onCancel={onCancel}
        onSubmit={async (values) => {
          const payload = { ...currentInitial, ...values };
          if (payload.tooth === "") payload.tooth = null;
          await api(
            `/api/erp/treatments${item ? `/${item.id}` : ""}`,
            item ? "PATCH" : "POST",
            payload,
          );
          onSaved();
        }}
      />
    </div>
  );
}

export function AppointmentForm({
  options,
  rescheduleId,
  initial,
  onCancel,
  onSaved,
}: {
  options: Options;
  rescheduleId?: string;
  initial?: Record<string, unknown>;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const user = useUser();
  const canEnterTime = user.role === "ADMIN" || user.role === "RECEPTION";
  const [manualTime, setManualTime] = useState(false);
  const [selectedStartTime, setStartTime] = useState(String(initial?.startTime || ""));
  const [selectedDoctorId, setDoctorId] = useState(
    String(initial?.doctorId || options.doctors[0]?.id || ""),
  );
  // "" = general appointment (no service; length = generalAppointmentMinutes).
  // Only ADMIN/RECEPTION may attach a service while booking.
  const [serviceId, setServiceId] = useState(String(initial?.serviceId || ""));
  const [date, setDate] = useState(String(initial?.date || today()));
  const selectedService = options.services.find((s) => s.id === serviceId);
  const eligibleDoctors = options.doctors.filter(
    (d) =>
      !selectedService?.doctorIds?.length ||
      selectedService.doctorIds.includes(d.id),
  );
  const doctorId = eligibleDoctors.some((d) => d.id === selectedDoctorId)
    ? selectedDoctorId
    : eligibleDoctors[0]?.id || "";
  const {
    data: availability,
    error: slotError,
    loading: slotsLoading,
    retry,
  } = useResource<{ slots: string[] }>(
    doctorId && date
      ? `/api/erp/availability?${new URLSearchParams({ doctorId, date, ...(serviceId ? { serviceId } : {}), ...(rescheduleId ? { excludeId: rescheduleId } : {}) })}`
      : null,
  );
  const slots = availability?.slots || [];
  const startTime = manualTime || slots.includes(selectedStartTime) ? selectedStartTime : "";
  return (
    <>
      <div className="appointment-availability">
        <h3>{user.role === "RECEPTION" ? "2. Эмч, цаг сонгох" : "Боломжит цаг шалгах"}</h3>
        <div>
          {canEnterTime && <label>Үйлчилгээ (заавал биш)<select
            aria-label="Боломжит цагийн үйлчилгээ"
            value={serviceId}
            onChange={(e) => { setServiceId(e.target.value); setStartTime(""); }}
          >
            <option value="">{GENERAL_APPOINTMENT_LABEL} (ерөнхий хугацаа)</option>
            {options.services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}{s.duration ? ` · ${s.duration} мин` : ""}
              </option>
            ))}
          </select></label>}
          <label>Эмч<select
            aria-label="Боломжит цагийн эмч"
            value={doctorId}
            onChange={(e) => { setDoctorId(e.target.value); setStartTime(""); }}
          >
            {eligibleDoctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select></label>
          <label>Огноо<input
            aria-label="Боломжит цагийн өдөр"
            type="date"
            value={date}
            min={today()}
            onChange={(e) => { setDate(e.target.value); setStartTime(""); }}
          /></label>
        </div>
        <p>
          {slotsLoading
            ? "Боломжит цаг ачаалж байна…"
            : slotError ||
              (slots.length
                ? slots.join(" · ")
                : "Энэ өдөр боломжит цаг байхгүй байна.")}
        </p>
        {slotError && <Feedback retry={retry}>{slotError}</Feedback>}
        {canEnterTime && <label className="appointment-manual-toggle"><input type="checkbox" checked={manualTime} onChange={e => { setManualTime(e.target.checked); setStartTime(""); }} /> Утсаар авсан захиалга — цагийг гараар оруулах</label>}
        <label className="appointment-time-field">Эхлэх цаг
          {manualTime ? <input aria-label="Эхлэх цаг" type="time" step="60" value={startTime} onChange={e => setStartTime(e.target.value)} /> : <select aria-label="Эхлэх цаг" value={startTime} disabled={slotsLoading} onChange={e => setStartTime(e.target.value)}><option value="">{slotsLoading ? "Цаг ачаалж байна…" : "Цаг сонгох"}</option>{slots.map(s => <option key={s} value={s}>{s}</option>)}</select>}
        </label>
        {manualTime && <p>Тусгай цаг оноох: ердийн ажлын хуваарь, чөлөөний хязгаараас гадуур цаг товлож болно. Сонгосон цаг өөр захиалгатай давхцахгүй, үйлчилгээний хугацаанд хүрэлцэх ёстой.</p>}
      </div>
      <EntityForm
        fields={[
          ...(initial?.patientId
            ? []
            : [
                {
                  key: "patientId",
                  label: "Бүртгэлтэй өвчтөн сонгох (эсвэл доор шинээр бүртгэх)",
                  type: "patient" as const,
                },
                { key: "name", label: "Шинэ өвчтөний нэр" },
                {
                  key: "phone",
                  label: "Шинэ өвчтөний утас",
                  type: "tel" as const,
                },
              ]),
          { key: "note", label: "Тэмдэглэл", type: "textarea" },
        ]}
        initial={initial}
        onCancel={onCancel}
        submitLabel="Цаг баталгаажуулах"
        onSubmit={async (values) => {
          if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime))
            throw new Error("Эхлэх цагаа сонгох эсвэл гараар оруулна уу.");
          if (!manualTime && (slotsLoading || !slots.includes(startTime)))
            throw new Error("Одоогийн боломжит цагаас сонгоно уу.");
          let payload: Record<string, unknown> = {
            ...initial,
            ...values,
            startTime,
            force: manualTime && canEnterTime,
            doctorId,
            serviceId: serviceId || null,
            date,
          };
          if (payload.patientId) {
            const patient = await api<Entity>(
              `/api/erp/patients/${payload.patientId}`,
            );
            payload = { ...payload, name: patient.name, phone: patient.phone };
          } else {
            // An unselected optional patient picker is not a patient UUID.
            delete payload.patientId;
            if (!payload.name || !payload.phone)
              throw new Error("Өвчтөн сонгох эсвэл нэр, утсыг оруулна уу.");
          }
          await api(
            rescheduleId
              ? `/api/erp/reschedule/${rescheduleId}`
              : "/api/erp/appointments",
            "POST",
            payload,
          );
          onSaved();
        }}
      />
    </>
  );
}

function PatientCard({
  patient,
  onRepeat,
  onTreatment,
}: {
  patient: Entity;
  onRepeat: (a: Entity) => void;
  onTreatment: (tooth: number) => void;
}) {
  const user = useUser();
  const [notes, setNotes] = useState(patient.notes || []);
  const [transfers, setTransfers] = useState(patient.transfers || []);
  const [noteText, setNoteText] = useState("");
  const [noteBusy, setNoteBusy] = useState(false);
  useModalGuard(noteBusy);
  const [cardError, setCardError] = useState("");
  const [cardMessage, setCardMessage] = useMessage();
  const [transferDoctors, setTransferDoctors] = useState<Entity[]>([]);
  const [transferOpen, setTransferOpen] = useState(false);
  const odontogramState = useMemo<OdontogramState>(() => {
    const state: OdontogramState = {};
    (patient.treatments || []).forEach((t) => {
      if (!t.tooth) return;
      const num = Number(t.tooth);
      if (!state[num]) state[num] = {};

      const text = `${t.diagnosis || ""} ${t.procedure || ""} ${t.note || ""}`.toLowerCase();
      let cond: SurfaceCondition = "completed";
      if (text.includes("авах") || text.includes("авхуулсан") || text.includes("байхгүй")) {
        cond = "extracted";
      } else if (text.includes("суваг") || text.includes("имплант") || text.includes("пульпит")) {
        cond = "endodontic";
      } else if (text.includes("хуучин") || text.includes("титэм") || text.includes("restoration")) {
        cond = "restoration";
      } else if (text.includes("цоорол") || text.includes("caries")) {
        cond = "caries";
      }
      state[num].status = cond;
    });
    return state;
  }, [patient.treatments]);
  return (
    <div className="patient-card modern-patient-card" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Top Header Card */}
      <div
        className="patient-card-top"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "20px 24px",
          background: "linear-gradient(135deg, rgba(15, 23, 42, 0.8), rgba(30, 41, 59, 0.7))",
          borderRadius: 20,
          border: "1px solid rgba(255, 255, 255, 0.1)",
          backdropFilter: "blur(12px)",
          flexWrap: "wrap",
          gap: 16,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span
            className="patient-avatar large"
            style={{
              width: 56,
              height: 56,
              borderRadius: "50%",
              background: "linear-gradient(135deg, #0f766e, #14b8a6)",
              color: "#ffffff",
              display: "grid",
              placeItems: "center",
              fontSize: 22,
              fontWeight: 800,
              boxShadow: "0 4px 14px rgba(20, 184, 166, 0.35)",
            }}
          >
            {patient.name?.slice(0, 1)}
          </span>
          <div>
            <h3 style={{ margin: "0 0 4px", fontSize: "1.35rem", fontWeight: 800, color: "#f8fafc" }}>
              {patient.name}
            </h3>
            <p style={{ margin: 0, color: "#94a3b8", fontSize: "0.9rem" }}>
              📱 {patient.phone} · 🎂 {patient.birthDate || "Төрсөн огноо бүртгэлгүй"}
              {patientAge(patient.birthDate || "") !== null
                ? ` · ${patientAge(patient.birthDate || "")} настай`
                : ""}
            </p>
          </div>
        </div>
        <a
          href={`/api/export/patient?id=${patient.id}`}
          className="erp-secondary"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 18px",
            borderRadius: 12,
            background: "rgba(20, 184, 166, 0.15)",
            border: "1px solid rgba(20, 184, 166, 0.3)",
            color: "#2dd4bf",
            fontWeight: 600,
            textDecoration: "none",
          }}
        >
          <Download size={16} />
          PDF карт татах
        </a>
      </div>

      {/* Info Cards Grid (Allergies, History, Guardian, Address) */}
      <div
        className="patient-info-grid"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 14,
        }}
      >
        <div
          style={{
            padding: "14px 18px",
            borderRadius: 16,
            background: patient.allergies ? "rgba(239, 68, 68, 0.1)" : "rgba(30, 41, 59, 0.5)",
            border: `1px solid ${patient.allergies ? "rgba(239, 68, 68, 0.3)" : "rgba(255, 255, 255, 0.08)"}`,
          }}
        >
          <span style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: patient.allergies ? "#f87171" : "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" }}>
            🚨 Харшил
          </span>
          <strong style={{ display: "block", marginTop: 4, fontSize: "0.95rem", color: patient.allergies ? "#fca5a5" : "#cbd5e1" }}>
            {patient.allergies || "Харшил бүртгэгдээгүй"}
          </strong>
        </div>

        <div
          style={{
            padding: "14px 18px",
            borderRadius: 16,
            background: "rgba(30, 41, 59, 0.5)",
            border: "1px solid rgba(255, 255, 255, 0.08)",
          }}
        >
          <span style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#38bdf8", textTransform: "uppercase", letterSpacing: "0.05em" }}>
            📋 Өвчний түүх
          </span>
          <strong style={{ display: "block", marginTop: 4, fontSize: "0.95rem", color: "#cbd5e1" }}>
            {patient.medicalHistory || "Эмгэг түүх бүртгэгдээгүй"}
          </strong>
        </div>

        {patient.guardianName && (
          <div
            style={{
              padding: "14px 18px",
              borderRadius: 16,
              background: "rgba(30, 41, 59, 0.5)",
              border: "1px solid rgba(255, 255, 255, 0.08)",
            }}
          >
            <span style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#a78bfa", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              👤 Асран хамгаалагч
            </span>
            <strong style={{ display: "block", marginTop: 4, fontSize: "0.95rem", color: "#cbd5e1" }}>
              {patient.guardianName} ({patient.guardianPhone})
            </strong>
          </div>
        )}

        <div
          style={{
            padding: "14px 18px",
            borderRadius: 16,
            background: "rgba(30, 41, 59, 0.5)",
            border: "1px solid rgba(255, 255, 255, 0.08)",
          }}
        >
          <span style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" }}>
            📍 Хаяг
          </span>
          <strong style={{ display: "block", marginTop: 4, fontSize: "0.95rem", color: "#cbd5e1" }}>
            {patient.address || "Хаяг бүртгэлгүй"}
          </strong>
        </div>
      </div>
      <section
        className="patient-internal-notes"
        aria-labelledby="internal-notes-title"
        style={{
          background: "rgba(17, 24, 39, 0.6)",
          border: "1px solid rgba(255, 255, 255, 0.08)",
          borderRadius: 20,
          padding: 24,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ padding: 8, borderRadius: 12, background: "rgba(20, 184, 166, 0.12)", color: "#14b8a6", border: "1px solid rgba(20, 184, 166, 0.25)" }}>
              <FileText size={18} />
            </span>
            <div>
              <h3 id="internal-notes-title" style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, color: "#f8fafc" }}>
                Эмнэлгийн дотоод тэмдэглэл
              </h3>
              <p style={{ margin: "2px 0 0", fontSize: "0.8rem", color: "#94a3b8" }}>
                Эмч, ресепшний өвчтөнтэй холбоотой дотоод санамж, онцгой анхааруулга
              </p>
            </div>
          </div>
          {user.role !== "RECEPTION" && (
            <button
              className="erp-secondary"
              onClick={async () => {
                try {
                  const response = await api<{ items: Entity[] }>(
                    "/api/erp/transfer-options",
                  );
                  setTransferDoctors(response.items);
                  setTransferOpen(true);
                  setCardError("");
                } catch (e) {
                  setCardError((e as Error).message);
                }
              }}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 12 }}
            >
              <ArrowUpRight size={15} />
              Эмчид шилжүүлэх
            </button>
          )}
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setNoteBusy(true);
            setCardError("");
            try {
              await api("/api/erp/patient-notes", "POST", {
                patientId: patient.id,
                content: noteText,
              });
              const updated = await api<Entity>(
                `/api/erp/patients/${patient.id}`,
              );
              setNotes(updated.notes || []);
              setNoteText("");
              setCardMessage("Тэмдэглэл карт дээр хадгалагдлаа.");
            } catch (e) {
              setCardError((e as Error).message);
            } finally {
              setNoteBusy(false);
            }
          }}
          style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 18 }}
        >
          <label htmlFor="patient-note" style={{ fontSize: "0.85rem", fontWeight: 600, color: "#cbd5e1" }}>
            Шинэ тэмдэглэл нэмэх
          </label>
          <textarea
            id="patient-note"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            maxLength={10000}
            required
            rows={3}
            placeholder="Өвчтөний тухай эмнэлгийн дотоод тэмдэглэл, зан байдал, онцгой анхаарах зүйлс…"
            style={{
              width: "100%",
              borderRadius: 14,
              background: "rgba(30, 41, 59, 0.6)",
              border: "1px solid rgba(255, 255, 255, 0.12)",
              padding: "12px 14px",
              color: "#f8fafc",
              fontSize: "0.9rem",
              lineHeight: 1.5,
              resize: "vertical",
            }}
          />
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button
              className="erp-primary"
              disabled={noteBusy || !noteText.trim()}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "10px 20px", borderRadius: 12, fontWeight: 700 }}
            >
              {noteBusy ? "Хадгалж байна…" : "Тэмдэглэл хадгалах"}
            </button>
          </div>
        </form>
        {notes.length ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {notes.map((note) => (
              <div
                key={note.id}
                style={{
                  background: "rgba(30, 41, 59, 0.4)",
                  border: "1px solid rgba(255, 255, 255, 0.06)",
                  borderRadius: 14,
                  padding: "14px 18px",
                }}
              >
                <p style={{ margin: "0 0 8px", color: "#f1f5f9", fontSize: "0.92rem", lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
                  {note.content}
                </p>
                <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: "0.78rem", color: "#94a3b8" }}>
                  <span style={{ fontWeight: 700, color: "#cbd5e1" }}>{note.author?.name}</span>
                  <span style={{ padding: "2px 8px", borderRadius: 6, background: "rgba(255, 255, 255, 0.08)", color: "#a5b4fc" }}>
                    {roleNames[note.author?.role || "DOCTOR"]}
                  </span>
                  <span>{note.createdAt ? clinicTimestamp(note.createdAt) : ""}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted" style={{ margin: "8px 0 0", color: "#64748b", fontSize: "0.88rem" }}>
            Дотоод тэмдэглэл бүртгэлгүй байна.
          </p>
        )}
      </section>
      {transferOpen && (
        <section
          className="patient-transfer-form"
          style={{
            background: "rgba(17, 24, 39, 0.7)",
            border: "1px solid rgba(20, 184, 166, 0.3)",
            borderRadius: 20,
            padding: 24,
            boxShadow: "0 10px 30px rgba(0, 0, 0, 0.25)",
          }}
        >
          <div style={{ marginBottom: 16 }}>
            <h3 style={{ margin: "0 0 4px", fontSize: "1.1rem", fontWeight: 700, color: "#f8fafc" }}>
              Өвчтөнийг эмчид шилжүүлэх
            </h3>
            <p style={{ margin: 0, fontSize: "0.85rem", color: "#94a3b8" }}>
              Карт, эмчилгээний түүхийг хүлээн авах эмчид нээнэ.
            </p>
          </div>
          <EntityForm
            fields={[
              ...(user.role === "ADMIN"
                ? [
                    {
                      key: "sourceDoctorId",
                      label: "Шилжүүлж буй эмч",
                      type: "select" as const,
                      required: true,
                      options: option(transferDoctors),
                    },
                  ]
                : []),
              {
                key: "targetDoctorId",
                label: "Хүлээн авах эмч",
                type: "select",
                required: true,
                options: option(
                  transferDoctors.filter((d) => d.id !== user.doctorId),
                ),
              },
              {
                key: "reason",
                label: "Шилжүүлэх шалтгаан",
                type: "textarea",
                required: true,
              },
            ]}
            initial={{
              sourceDoctorId:
                user.doctorId || patient.appointments?.[0]?.doctorId,
            }}
            onCancel={() => setTransferOpen(false)}
            submitLabel="Шилжүүлэх"
            onSubmit={async (data) => {
              await api("/api/erp/transfers", "POST", {
                ...data,
                sourceDoctorId: user.doctorId || data.sourceDoctorId,
                patientId: patient.id,
              });
              const updated = await api<Entity>(
                `/api/erp/patients/${patient.id}`,
              );
              setTransfers(updated.transfers || []);
              setTransferOpen(false);
              setCardMessage("Өвчтөний карт хүлээн авах эмчид нээгдлээ.");
            }}
          />
        </section>
      )}
      {transfers.length > 0 && (
        <section
          className="patient-transfer-history"
          style={{
            background: "rgba(17, 24, 39, 0.6)",
            border: "1px solid rgba(255, 255, 255, 0.08)",
            borderRadius: 20,
            padding: 20,
          }}
        >
          <h3 style={{ margin: "0 0 12px", fontSize: "1rem", fontWeight: 700, color: "#f8fafc" }}>
            Эмч хоорондын шилжүүлэг
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {transfers.map((t) => (
              <div
                key={t.id}
                style={{
                  background: "rgba(30, 41, 59, 0.4)",
                  border: "1px solid rgba(255, 255, 255, 0.06)",
                  borderRadius: 14,
                  padding: "12px 16px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <strong style={{ color: "#38bdf8", fontSize: "0.92rem" }}>
                    {t.sourceDoctor?.name} ➔ {t.targetDoctor?.name}
                  </strong>
                  <small style={{ color: "#94a3b8", fontSize: "0.78rem" }}>
                    {t.createdAt ? clinicTimestamp(t.createdAt) : ""}
                  </small>
                </div>
                <p style={{ margin: 0, color: "#cbd5e1", fontSize: "0.88rem" }}>{t.reason}</p>
              </div>
            ))}
          </div>
        </section>
      )}
      {cardError && (
        <div className="erp-alert" role="alert">
          {cardError}
        </div>
      )}
      {cardMessage && (
        <p className="card-success" role="status">
          {cardMessage}
        </p>
      )}
      <section className="tooth-chart-wrapper">
        <div className="odontogram-section-heading">
          <span className="odontogram-section-icon" aria-hidden="true">
            <Activity size={18} />
          </span>
          <div className="odontogram-section-copy">
            <h3>
              Шүдний схем · Интерактив одонтограм
            </h3>
            <p>
              Таван гадаргууг тус тусад нь харах, шүд сонгон эмчилгээний
              бүртгэлд шилжих боломжтой.
            </p>
          </div>
        </div>
        <InteractiveOdontogram
          initialState={odontogramState}
          onTreatTooth={user.role === "RECEPTION" ? undefined : onTreatment}
          readOnly={user.role === "RECEPTION"}
        />
      </section>

      <section
        className="patient-appointments"
        style={{
          background: "rgba(17, 24, 39, 0.6)",
          border: "1px solid rgba(255, 255, 255, 0.08)",
          borderRadius: 20,
          padding: 24,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ padding: 8, borderRadius: 12, background: "rgba(20, 184, 166, 0.12)", color: "#14b8a6", border: "1px solid rgba(20, 184, 166, 0.25)" }}>
              <CalendarDays size={18} />
            </span>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, color: "#f8fafc" }}>
                Үзлэгийн түүх
              </h3>
              <p style={{ margin: "2px 0 0", fontSize: "0.8rem", color: "#94a3b8" }}>
                Өвчтөний цаг товлол, ирц ба үзлэгийн явцын бүртгэл
              </p>
            </div>
          </div>
          <span style={{ fontSize: "0.8rem", fontWeight: 700, padding: "4px 12px", borderRadius: 20, background: "rgba(30, 41, 59, 0.8)", color: "#94a3b8", border: "1px solid rgba(255, 255, 255, 0.08)" }}>
            {patient.appointments?.length || 0} үзлэг
          </span>
        </div>
        {!patient.appointments?.length ? (
          <Empty text="Үзлэгийн түүх бүртгэлгүй байна." />
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {patient.appointments.map((a) => (
              <div
                key={a.id}
                style={{
                  background: "rgba(30, 41, 59, 0.45)",
                  border: "1px solid rgba(255, 255, 255, 0.07)",
                  borderRadius: 16,
                  padding: "16px 20px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 16,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: "1 1 300px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <strong style={{ fontSize: "1.05rem", color: "#f8fafc", fontWeight: 700 }}>
                      {serviceLabel(a.service)}
                    </strong>
                    <span style={{ fontSize: "0.8rem", fontWeight: 600, color: "#2dd4bf", background: "rgba(20, 184, 166, 0.12)", border: "1px solid rgba(20, 184, 166, 0.25)", padding: "2px 8px", borderRadius: 8 }}>
                      {a.date} · {a.startTime}
                    </span>
                    <span style={{ fontSize: "0.82rem", color: "#94a3b8" }}>
                      Эмч: <strong style={{ color: "#cbd5e1" }}>{a.doctor?.name}</strong>
                    </span>
                  </div>
                  {a.birthDate && (
                    <div style={{ fontSize: "0.78rem", color: "#94a3b8" }}>
                      Төрсөн: {a.birthDate} · ({patientAge(a.birthDate)} настай)
                    </div>
                  )}
                  {a.guardianName && (
                    <div style={{ fontSize: "0.78rem", color: "#94a3b8" }}>
                      Асран хамгаалагч: <span style={{ color: "#cbd5e1" }}>{a.guardianName} ({a.guardianPhone})</span>
                    </div>
                  )}
                  {a.note && (
                    <div style={{ fontSize: "0.84rem", color: "#e2e8f0", background: "rgba(15, 23, 42, 0.5)", border: "1px solid rgba(255, 255, 255, 0.05)", padding: "8px 12px", borderRadius: 10, marginTop: 4 }}>
                      <span style={{ color: "#94a3b8" }}>Зовиур: </span>{a.note}
                    </div>
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <Badge value={a.status || ""} />
                  {user.role !== "DOCTOR" && (
                    <button
                      className="erp-secondary"
                      onClick={() => onRepeat(a)}
                      style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 12, fontSize: "0.85rem" }}
                    >
                      <CalendarDays size={15} />
                      Давтан цаг
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section
        className="patient-treatments"
        style={{
          background: "rgba(17, 24, 39, 0.6)",
          border: "1px solid rgba(255, 255, 255, 0.08)",
          borderRadius: 20,
          padding: 24,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ padding: 8, borderRadius: 12, background: "rgba(139, 92, 246, 0.12)", color: "#a78bfa", border: "1px solid rgba(139, 92, 246, 0.25)" }}>
              <Stethoscope size={18} />
            </span>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, color: "#f8fafc" }}>
                Эмчилгээний түүх
              </h3>
              <p style={{ margin: "2px 0 0", fontSize: "0.8rem", color: "#94a3b8" }}>
                Шүд бүрийн онош, хийгдсэн ажилбар, протокол ба өртөг
              </p>
            </div>
          </div>
          <span style={{ fontSize: "0.8rem", fontWeight: 700, padding: "4px 12px", borderRadius: 20, background: "rgba(30, 41, 59, 0.8)", color: "#94a3b8", border: "1px solid rgba(255, 255, 255, 0.08)" }}>
            {patient.treatments?.length || 0} эмчилгээ
          </span>
        </div>
        {!patient.treatments?.length ? (
          <Empty text="Эмчилгээний тэмдэглэл бүртгэлгүй байна." />
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {patient.treatments.map((t) => (
              <div
                key={t.id}
                style={{
                  background: "rgba(30, 41, 59, 0.45)",
                  border: "1px solid rgba(255, 255, 255, 0.07)",
                  borderRadius: 16,
                  padding: "18px 20px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ fontSize: "0.82rem", fontWeight: 800, padding: "3px 10px", borderRadius: 8, background: "rgba(20, 184, 166, 0.15)", color: "#2dd4bf", border: "1px solid rgba(20, 184, 166, 0.3)" }}>
                      🦷 Шүд #{t.tooth || "—"}
                    </span>
                    <strong style={{ fontSize: "1.05rem", color: "#f8fafc", fontWeight: 700 }}>
                      {t.service?.name}
                    </strong>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: "0.82rem", color: "#94a3b8" }}>
                    <span>{t.date}</span>
                    <span>·</span>
                    <span style={{ color: "#cbd5e1" }}>{t.doctor?.name}</span>
                  </div>
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  <span style={{ fontSize: "0.82rem", fontWeight: 600, padding: "4px 10px", borderRadius: 8, background: "rgba(245, 158, 11, 0.12)", color: "#fcd34d", border: "1px solid rgba(245, 158, 11, 0.25)" }}>
                    Онош: {t.diagnosis}
                  </span>
                </div>

                {t.procedure && (
                  <p style={{ margin: 0, fontSize: "0.9rem", color: "#e2e8f0", lineHeight: 1.5 }}>
                    {t.procedure}
                  </p>
                )}

                {t.note && (
                  <div style={{ fontSize: "0.82rem", color: "#94a3b8", background: "rgba(15, 23, 42, 0.5)", border: "1px solid rgba(255, 255, 255, 0.04)", padding: "8px 12px", borderRadius: 8 }}>
                    Тэмдэглэл: {t.note}
                  </div>
                )}

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: "1px solid rgba(255, 255, 255, 0.06)", paddingTop: 12, marginTop: 4 }}>
                  <span style={{ fontSize: "0.82rem", color: "#94a3b8" }}>Эмчилгээний дүн:</span>
                  <strong style={{ fontSize: "1.1rem", color: "#2dd4bf" }}>
                    <Money value={t.amount || 0} />
                  </strong>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {user.role !== "DOCTOR" && (
        <section
          className="patient-payments"
          style={{
            background: "rgba(17, 24, 39, 0.6)",
            border: "1px solid rgba(255, 255, 255, 0.08)",
            borderRadius: 20,
            padding: 24,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ padding: 8, borderRadius: 12, background: "rgba(16, 185, 129, 0.12)", color: "#34d399", border: "1px solid rgba(16, 185, 129, 0.25)" }}>
                <Wallet size={18} />
              </span>
              <div>
                <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, color: "#f8fafc" }}>
                  Төлбөрийн түүх ба Төлбөрийн үлдэгдэл
                </h3>
                <p style={{ margin: "2px 0 0", fontSize: "0.8rem", color: "#94a3b8" }}>
                  Кассанд хүлээн авсан төлбөрийн баримтууд ба тооцооны нийлбэр
                </p>
              </div>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 20 }}>
            {patient.payments?.filter((p) => !p.voidedAt).length ? (
              patient.payments
                ?.filter((p) => !p.voidedAt)
                .map((p) => (
                  <div
                    key={p.id}
                    style={{
                      background: "rgba(30, 41, 59, 0.45)",
                      border: "1px solid rgba(255, 255, 255, 0.07)",
                      borderRadius: 14,
                      padding: "12px 18px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <span style={{ fontSize: "0.88rem", fontWeight: 600, color: "#f8fafc" }}>{p.date}</span>
                      <Badge value={p.method || ""} />
                    </div>
                    <strong style={{ fontSize: "1rem", color: "#34d399" }}>
                      <Money value={p.amount || 0} />
                    </strong>
                  </div>
                ))
            ) : (
              <Empty text="Төлбөрийн баримт бүртгэгдээгүй байна." />
            )}
          </div>

          {(() => {
            const totalTreatments = (patient.treatments || []).reduce((s, t) => s + (t.amount || 0), 0);
            const totalPayments = (patient.payments || []).filter((p) => !p.voidedAt).reduce((s, p) => s + (p.amount || 0), 0);
            const diff = totalTreatments - totalPayments;
            return (
              <div
                style={{
                  background: diff > 0 ? "rgba(239, 68, 68, 0.08)" : "rgba(16, 185, 129, 0.08)",
                  border: diff > 0 ? "1px solid rgba(239, 68, 68, 0.25)" : "1px solid rgba(16, 185, 129, 0.25)",
                  borderRadius: 16,
                  padding: "18px 22px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 16,
                }}
              >
                <div>
                  <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                    Тооцооны баланс (Эмчилгээ − Төлсөн төлбөр)
                  </div>
                  <div style={{ fontSize: "0.88rem", color: "#cbd5e1", marginTop: 4 }}>
                    Нийт эмчилгээ: <strong>{money(totalTreatments)}</strong> · Нийт төлсөн: <strong>{money(totalPayments)}</strong>
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: "0.78rem", fontWeight: 700, color: diff > 0 ? "#f87171" : "#34d399", textTransform: "uppercase" }}>
                    {diff > 0 ? "Төлөгдөөгүй авлага" : diff < 0 ? "Илүү төлөлттэй" : "Тооцоо дууссан"}
                  </div>
                  <div style={{ fontSize: "1.35rem", fontWeight: 800, color: diff > 0 ? "#ef4444" : "#10b981" }}>
                    <Money value={diff} />
                  </div>
                </div>
              </div>
            );
          })()}
        </section>
      )}
    </div>
  );
}

export function CalendarView({
  items,
  date,
  mode,
  onPatient,
  reception = false,
  onBookSlot,
}: {
  items: Entity[];
  date: string;
  mode: string;
  reception?: boolean;
  onPatient: (id: string) => void;
  onBookSlot?: (date: string, time: string) => void;
}) {
  const start = new Date(`${date}T12:00:00Z`);
  if (mode === "week")
    start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const dates =
    mode === "month"
      ? Array.from(
          {
            length: new Date(
              Number(date.slice(0, 4)),
              Number(date.slice(5, 7)),
              0,
            ).getDate(),
          },
          (_, i) => `${date.slice(0, 7)}-${String(i + 1).padStart(2, "0")}`,
        )
      : Array.from({ length: mode === "week" ? 7 : 1 }, (_, i) => {
          const d = new Date(start);
          d.setUTCDate(d.getUTCDate() + i);
          return d.toISOString().slice(0, 10);
        });
  return (
    <div className={`calendar-grid calendar-${mode}`}>
      {dates.map((day) => {
        const appts = items
          .filter((a) => a.date === day)
          .sort((a, b) => (a.startTime || "").localeCompare(b.startTime || ""));
        return (
          <div
            className={`calendar-day ${day === today() ? "is-today" : ""}`}
            key={day}
          >
            <div className="calendar-day-title">
              <strong>
                {day.slice(8)}{" "}
                <small>
                  {weekdayNames[new Date(`${day}T12:00Z`).getUTCDay()]}
                </small>
              </strong>
              <span>{appts.length}</span>
            </div>
            {appts.length ? (
              appts.map((a) => (
                <button
                  className={`calendar-event event-${a.status?.toLowerCase()}`}
                  key={a.id}
                  style={reception ? { borderInlineStart: `4px solid ${["#0d9488", "#3b82f6", "#8b5cf6", "#d97706", "#db2777"][(a.doctorId || "").split("").reduce((n, c) => n + c.charCodeAt(0), 0) % 5]}` } : undefined}
                  onClick={() => onPatient(a.patientId!)}
                >
                  <strong>
                    {a.startTime}{reception ? `–${a.endTime}` : ""} · {a.patient?.name}
                  </strong>
                  <span>{serviceLabel(a.service)}</span>
                  <small>{a.doctor?.name}</small>
                  <Badge value={a.status || ""} />
                </button>
              ))
            ) : (
              <p className="calendar-free">Цаг товлоогүй</p>
            )}
            {onBookSlot && (
              <button
                type="button"
                className="calendar-quick-add-btn"
                onClick={() => onBookSlot(day, "09:00")}
              >
                + Цаг товлох
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function DashboardView({
  data,
  admin,
  reports,
}: {
  data: Dashboard;
  admin: boolean;
  reports: boolean;
}) {
  const metrics = admin
    ? [
        {
          label: "Нийт орлого",
          value: money(data.revenue || 0),
          icon: Wallet,
          color: "teal",
          hint: "Хадгалсан төлбөрийн нийлбэр",
        },
        {
          label: "Нийт зардал",
          value: money(data.expense || 0),
          icon: CreditCard,
          color: "amber",
          hint: "Бүртгэсэн зардлын нийлбэр",
        },
        {
          label: "Нийт захиалга",
          value: String(data.appointmentCount),
          icon: CalendarDays,
          color: "violet",
          hint: `${data.statuses.COMPLETED || 0} үзлэг дууссан`,
        },
        {
          label: "Үйлчлүүлэгч",
          value: String(data.patientCount),
          icon: Users,
          color: "blue",
          hint: "Давхардалгүй өвчтөний тоо",
        },
      ]
    : [
        {
          label: "Захиалга",
          value: String(data.appointmentCount),
          icon: CalendarDays,
          color: "teal",
          hint: "Сонгосон хугацаанд",
        },
        {
          label: "Өвчтөн",
          value: String(data.patientCount),
          icon: Users,
          color: "blue",
          hint: "Холбоотой өвчтөний тоо",
        },
        {
          label: "Хүлээгдэж буй",
          value: String(data.statuses.PENDING || 0),
          icon: Stethoscope,
          color: "amber",
          hint: "Баталгаажуулах захиалга",
        },
        {
          label: "Дууссан үзлэг",
          value: String(data.statuses.COMPLETED || 0),
          icon: Check,
          color: "violet",
          hint: "Эмчилгээ дууссан",
        },
      ];
  const monthly = data.monthly || [];
  const max = Math.max(1, ...monthly.flatMap((m) => [m.income, m.expense]));
  const chart =
    monthly.length === 1
      ? [{ label: "", income: 0, expense: 0 }, ...monthly]
      : monthly;
  const points = chart
    .map(
      (m, i) =>
        `${40 + i * (660 / Math.max(1, chart.length - 1))},${225 - (m.income / max) * 180}`,
    )
    .join(" ");
  const colors = [
    "#008a8c",
    "#8d83e8",
    "#5da6e7",
    "#eeae4c",
    "#ed8f9c",
    "#9bacc4",
  ];
  return (
    <>
      {admin && reports && (
        <section className="erp-panel service-report">
          <div className="panel-title">
            <div>
              <h2>Үйлчилгээ тус бүрийн тайлан</h2>
              <p>Эмчилгээний дүн болон тухайн захиалгад холбогдсон төлбөр</p>
            </div>
          </div>
          {data.byService?.length ? (
            <div
              className="erp-table-wrap"
              role="region"
              aria-label="Бүртгэлийн хүснэгт · хажуу тийш гүйлгэх"
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    <th scope="col">Үйлчилгээ</th>
                    <th scope="col">Захиалга</th>
                    <th scope="col">Дууссан</th>
                    <th scope="col">Эмчилгээ</th>
                    <th scope="col">Эмчилгээний дүн</th>
                    <th scope="col">Хүлээн авсан төлбөр</th>
                  </tr>
                </thead>
                <tbody>
                  {data.byService?.map((s) => (
                    <tr key={s.id}>
                      <td>{s.name}</td>
                      <td>{s.count}</td>
                      <td>{s.completed}</td>
                      <td>{s.treatments}</td>
                      <td>{money(s.charges)}</td>
                      <td>{money(s.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty text="Үйлчилгээгээр харуулах тайлангийн мэдээлэл байхгүй." />
          )}
          <small>
            Захиалгад холбоогүй шууд төлбөрийг үйлчилгээнд хуваарилахгүй.
            Үйлчилгээгээр шүүхэд нийтлэг зардлыг оруулахгүй.
          </small>
        </section>
      )}

      <div className="metric-grid">
        {metrics.map((m) => (
          <div className="metric-card" key={m.label}>
            <div className="metric-top">
              <span>{m.label}</span>
              <span className={`metric-icon ${m.color}`}>
                <m.icon size={20} />
              </span>
            </div>
            <strong>{m.value}</strong>
            <small>{m.hint}</small>
          </div>
        ))}
      </div>
      <div className="dashboard-grid">
        {admin && (
          <section className="erp-panel cashflow-panel">
            <div className="panel-title">
              <div>
                <h2>Мөнгөн урсгал</h2>
                <p>Бодитоор бүртгэсэн орлого, зардал</p>
              </div>
              <span className="subtle-icon">
                <TrendingUp size={19} />
              </span>
            </div>
            <div className="cashflow-total">
              <span>
                <small>ЦЭВЭР ДҮН</small>
                <strong>{money(data.net || 0)}</strong>
              </span>
              <span className="chart-legend">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-teal-500 mr-1.5" />
                Орлого
              </span>
            </div>
            {monthly.length ? (
              <div className="line-chart">
                <svg
                  viewBox="0 0 740 260"
                  role="img"
                  aria-label="Сараар харуулсан орлогын график"
                >
                  <defs>
                    <linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#00858a" stopOpacity=".17" />
                      <stop offset="100%" stopColor="#00858a" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {[0, 1, 2, 3].map((v) => (
                    <g key={v}>
                      <line
                        x1="40"
                        y1={45 + v * 60}
                        x2="700"
                        y2={45 + v * 60}
                        stroke="#e5eaf0"
                        strokeDasharray="3 6"
                      />
                      <text x="0" y={49 + v * 60} fontSize="10" fill="#94a0b0">
                        {Math.round((max * (1 - v / 3)) / 1000)}k
                      </text>
                    </g>
                  ))}
                  <polygon
                    points={`40,225 ${points} 700,225`}
                    fill="url(#chartFill)"
                  />
                  <polyline
                    points={points}
                    stroke="#00858a"
                    strokeWidth="3"
                    fill="none"
                    strokeLinejoin="round"
                  />
                  {chart.map((m, i) => (
                    <g key={i}>
                      <circle
                        cx={40 + i * (660 / Math.max(1, chart.length - 1))}
                        cy={225 - (m.income / max) * 180}
                        r="4"
                        fill="white"
                        stroke="#00858a"
                        strokeWidth="2"
                      >
                        <title>
                          {m.label}: {money(m.income)}
                        </title>
                      </circle>
                      <text
                        x={40 + i * (660 / Math.max(1, chart.length - 1))}
                        y="252"
                        fontSize="10"
                        fill="#94a0b0"
                        textAnchor="middle"
                      >
                        {m.label}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
            ) : (
              <Empty text="Орлого бүртгэгдэхэд график харагдана." />
            )}
          </section>
        )}
        <section className="erp-panel status-panel">
          <div className="panel-title">
            <div>
              <h2>Захиалгын төлөв</h2>
              <p>Үзлэгийн явцын тойм</p>
            </div>
            <MoreHorizontal size={20} />
          </div>
          <div
            className="status-donut"
            style={{
              background: data.appointmentCount
                ? `conic-gradient(${Object.entries(data.statuses)
                    .map(([, count], i, all) => {
                      const before =
                        (all.slice(0, i).reduce((s, [, n]) => s + n, 0) /
                          data.appointmentCount) *
                        100;
                      return `${colors[i % colors.length]} ${before}% ${before + (count / data.appointmentCount) * 100}%`;
                    })
                    .join(",")})`
                : "#1e293b",
            }}
          >
            <div>
              <small>НИЙТ ЗАХИАЛГА</small>
              <strong>{data.appointmentCount}</strong>
            </div>
          </div>
          <div className="status-list" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 16 }}>
            {Object.entries(data.statuses).map(([status, count], i) => (
              <div
                key={status}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "8px 12px",
                  borderRadius: 10,
                  background: "rgba(30, 41, 59, 0.4)",
                  border: "1px solid rgba(255, 255, 255, 0.05)",
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.82rem", color: "#cbd5e1" }}>
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      background: colors[i % colors.length],
                      flexShrink: 0,
                    }}
                  />
                  {statusNames[status] || status}
                </span>
                <span
                  style={{
                    fontSize: "0.82rem",
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: 6,
                    background: "rgba(255, 255, 255, 0.08)",
                    color: "#f8fafc",
                  }}
                >
                  {count}
                </span>
              </div>
            ))}
          </div>
        </section>
        {admin && (
          <section className="erp-panel income-panel">
            <div className="panel-title">
              <div>
                <h2>Орлого ба зардал</h2>
                <p>Сар бүрийн харьцуулалт</p>
              </div>
              <span className="category-tag">MNT</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 20 }}>
              <div
                style={{
                  padding: "14px 16px",
                  borderRadius: 14,
                  background: "rgba(20, 184, 166, 0.08)",
                  border: "1px solid rgba(20, 184, 166, 0.2)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.75rem", fontWeight: 700, color: "#2dd4bf", textTransform: "uppercase" }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#14b8a6" }} />
                  Нийт орлого
                </span>
                <strong style={{ fontSize: "1.25rem", fontWeight: 800, color: "#f8fafc" }}>
                  {money(data.revenue || 0)}
                </strong>
              </div>
              <div
                style={{
                  padding: "14px 16px",
                  borderRadius: 14,
                  background: "rgba(245, 158, 11, 0.08)",
                  border: "1px solid rgba(245, 158, 11, 0.2)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.75rem", fontWeight: 700, color: "#fcd34d", textTransform: "uppercase" }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#f59e0b" }} />
                  Нийт зардал
                </span>
                <strong style={{ fontSize: "1.25rem", fontWeight: 800, color: "#f8fafc" }}>
                  {money(data.expense || 0)}
                </strong>
              </div>
            </div>
            {monthly.length ? (
              <div style={{ display: "flex", alignItems: "flex-end", gap: 12, height: 160, padding: "10px 0", borderBottom: "1px solid rgba(255, 255, 255, 0.08)" }}>
                {monthly.map((m) => (
                  <div key={m.label} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 8, height: "100%", justifyContent: "flex-end" }}>
                    <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: "100%" }}>
                      <div
                        style={{
                          width: 14,
                          height: `${Math.max(4, (m.income / max) * 120)}px`,
                          borderRadius: "4px 4px 0 0",
                          background: "linear-gradient(180deg, #14b8a6 0%, #0d9488 100%)",
                          boxShadow: "0 2px 8px rgba(20, 184, 166, 0.3)",
                        }}
                        title={`Орлого: ${money(m.income)}`}
                      />
                      <div
                        style={{
                          width: 14,
                          height: `${Math.max(4, (m.expense / max) * 120)}px`,
                          borderRadius: "4px 4px 0 0",
                          background: "linear-gradient(180deg, #f59e0b 0%, #d97706 100%)",
                          boxShadow: "0 2px 8px rgba(245, 158, 11, 0.3)",
                        }}
                        title={`Зардал: ${money(m.expense)}`}
                      />
                    </div>
                    <span style={{ fontSize: "0.72rem", color: "#94a3b8", fontWeight: 600 }}>{m.label.slice(5)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <Empty text="Гүйлгээний мэдээлэл байхгүй." />
            )}
          </section>
        )}
        <section className="erp-panel doctor-workload">
          <div className="panel-title">
            <div>
              <h2>{admin ? "Эмчийн ачаалал" : "Шуурхай үйлдэл"}</h2>
              <p>
                {admin
                  ? "Сонгосон хугацааны захиалгаар"
                  : "Өдөр тутмын ажлын холбоосууд"}
              </p>
            </div>
            <Stethoscope size={20} />
          </div>
          {admin ? (
            data.byDoctor?.length ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {data.byDoctor.map((d) => {
                  const pct = Math.round((d.count / Math.max(1, data.appointmentCount)) * 100);
                  return (
                    <div
                      key={d.name}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 14,
                        padding: "10px 14px",
                        borderRadius: 14,
                        background: "rgba(30, 41, 59, 0.4)",
                        border: "1px solid rgba(255, 255, 255, 0.05)",
                      }}
                    >
                      <span
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 12,
                          background: "linear-gradient(135deg, #0f766e 0%, #0284c7 100%)",
                          display: "grid",
                          placeItems: "center",
                          color: "#ffffff",
                          fontWeight: 800,
                          fontSize: "0.95rem",
                          flexShrink: 0,
                        }}
                      >
                        {d.name.slice(0, 1)}
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                          <strong style={{ fontSize: "0.92rem", color: "#f8fafc" }}>{d.name}</strong>
                          <span style={{ fontSize: "0.78rem", color: "#94a3b8" }}>{pct}%</span>
                        </div>
                        <div style={{ height: 6, borderRadius: 9999, background: "rgba(255, 255, 255, 0.08)", overflow: "hidden" }}>
                          <div
                            style={{
                              width: `${pct}%`,
                              height: "100%",
                              borderRadius: 9999,
                              background: "linear-gradient(90deg, #14b8a6 0%, #38bdf8 100%)",
                            }}
                          />
                        </div>
                      </div>
                      <span
                        style={{
                          padding: "4px 10px",
                          borderRadius: 20,
                          background: "rgba(20, 184, 166, 0.12)",
                          color: "#2dd4bf",
                          border: "1px solid rgba(20, 184, 166, 0.25)",
                          fontSize: "0.82rem",
                          fontWeight: 700,
                        }}
                      >
                        {d.count} үзлэг
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <Empty text="Эмчийн захиалга бүртгэлгүй." />
            )
          ) : (
            <div className="quick-links">
              <Link href="/erp/calendar">
                <CalendarDays />
                Өнөөдрийн хуваарь
                <ArrowUpRight />
              </Link>
              <Link href="/erp/patients">
                <Users />
                Өвчтөний карт
                <ArrowUpRight />
              </Link>
              <Link href="/erp/services">
                <Stethoscope />
                Үйлчилгээ хайх
                <ArrowUpRight />
              </Link>
            </div>
          )}
        </section>
        {admin && (
          <section className="erp-panel payment-summary">
            <div className="panel-title">
              <div>
                <h2>Төлбөрийн хэлбэр</h2>
                <p>Дотоод кассын бүртгэл</p>
              </div>
              <CreditCard size={20} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 12 }}>
              {Object.entries(data.methods || {}).map(([method, amount]) => (
                <div
                  key={method}
                  style={{
                    padding: "14px 16px",
                    borderRadius: 14,
                    background: "rgba(30, 41, 59, 0.45)",
                    border: "1px solid rgba(255, 255, 255, 0.07)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  <span style={{ fontSize: "0.8rem", color: "#94a3b8", fontWeight: 600 }}>
                    {methodNames[method] || method}
                  </span>
                  <strong style={{ fontSize: "1.1rem", color: "#34d399", fontWeight: 800 }}>
                    <Money value={amount} />
                  </strong>
                </div>
              ))}
            </div>
            {reports && (
              <div className="report-note" style={{ marginTop: 14 }}>
                Энэ нь стандарт тайлан. Тусгай загварыг дараа тохируулна. Банкны
                төлбөр баталгаажуулсан баримт биш.
              </div>
            )}
          </section>
        )}
        {admin && reports && data.cashSessions && data.cashSessions.length > 0 && (
          <section className="erp-panel cash-audit-panel" style={{ gridColumn: "1 / -1" }}>
            <div className="panel-title">
              <div>
                <h2>Кассын ээлжийн зөрүү хяналт (Cash Session Audit)</h2>
                <p>Ресепшний кассын ээлж хаалт, бодит тоолсон бэлэн мөнгө ба тооцооллын зөрүү</p>
              </div>
              <ShieldCheck size={20} />
            </div>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>Нээсэн / Хаасан</th>
                    <th>Ресепшн</th>
                    <th>Эхлэх бэлэн</th>
                    <th>Тооцоолсон бэлэн</th>
                    <th>Бодит бэлэн</th>
                    <th>Зөрүү</th>
                    <th>Тайлбар</th>
                  </tr>
                </thead>
                <tbody>
                  {data.cashSessions.map((cs) => {
                    const diff = cs.discrepancy ?? (cs.actualCash !== undefined && cs.expectedCash !== undefined ? (cs.actualCash || 0) - (cs.expectedCash || 0) : 0);
                    const hasDiff = diff !== 0;
                    return (
                      <tr key={cs.id}>
                        <td>
                          {clinicTimestamp(cs.openedAt)}
                          {cs.closedAt && <small style={{ display: "block", color: "#64748b" }}>Хаасан: {clinicTimestamp(cs.closedAt)}</small>}
                        </td>
                        <td><strong>{cs.receptionistName}</strong></td>
                        <td>{money(cs.openingCash)}</td>
                        <td>{cs.expectedCash !== null && cs.expectedCash !== undefined ? money(cs.expectedCash) : "—"}</td>
                        <td>{cs.actualCash !== null && cs.actualCash !== undefined ? money(cs.actualCash) : "—"}</td>
                        <td>
                          {hasDiff ? (
                            <span style={{ color: diff < 0 ? "#ef4444" : "#10b981", fontWeight: 700 }}>
                              {diff > 0 ? `+${money(diff)}` : money(diff)}
                            </span>
                          ) : (
                            <span style={{ color: "#10b981" }}>0 ₮ (Зөрүүгүй)</span>
                          )}
                        </td>
                        <td>
                          {cs.explanation ? <span title={cs.explanation}>{cs.explanation}</span> : <span style={{ color: "#94a3b8" }}>—</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </>
  );
}

/**
 * Opened from the Telegram «Веб дээр нээх» button: shows the appointment and
 * moves the calendar to its day. Doctors can only open their own.
 */
function AppointmentFocus({
  id,
  onDate,
}: {
  id: string;
  onDate: (date: string) => void;
}) {
  const { data, error, loading, retry } = useResource<Entity>(`/api/erp/appointments/${id}`);
  const [shownFor, setShownFor] = useState("");
  const [closed, setClosed] = useState(false);
  if (data?.date && shownFor !== data.id) {
    setShownFor(String(data.id));
    onDate(String(data.date));
  }
  if (closed) return null;
  if (loading) return <LoadingSkeleton />;
  if (error) return <Feedback retry={retry}>{error}</Feedback>;
  if (!data) return null;
  return (
    <section className="appointment-focus" aria-label="Сонгосон захиалга" role="region">
      <div>
        <p className="erp-kicker">Telegram-аас нээсэн захиалга</p>
        <h2>
          {data.patient?.name} · {data.date} {data.startTime}–{data.endTime}
        </h2>
        <p>
          {data.doctor?.name} · {serviceLabel(data.service)} ·{" "}
          <Badge value={String(data.status)} />
        </p>
        {data.note && <p className="appointment-focus-note">{data.note}</p>}
      </div>
      <div className="appointment-focus-actions">
        <Link className="erp-secondary" href={`/erp/patients?patient=${data.patientId}`}>
          Өвчтөний карт
        </Link>
        <button type="button" className="erp-secondary" onClick={() => setClosed(true)}>
          Хаах
        </button>
      </div>
    </section>
  );
}
