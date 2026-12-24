"use client";
import { patientFields } from "./patient-fields";
import { leaveKindNames } from "@/lib/work-schedule";
import { type Entity, type Field } from "../ui";
import { methodNames, today, type Role } from "@/lib/domain";
export type Options = { services: Entity[]; doctors: Entity[] };

export type Dashboard = {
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

export const titles: Record<string, { title: string; subtitle: string }> = {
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

export const roleTitles: Partial<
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

export const weekdayNames = [
  "Ням",
  "Даваа",
  "Мягмар",
  "Лхагва",
  "Пүрэв",
  "Баасан",
  "Бямба",
];

export const option = (items: Entity[]) =>
  items.map((i) => ({ value: i.id, label: i.name || i.id }));

export const required = (
  key: string,
  label: string,
  type: Field["type"] = "text",
): Field => ({ key, label, type, required: true });

export function fieldsFor(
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
    ...required("serviceId", "Үйлчилгээ", "service"),
    options: option(options.services),
    services: options.services,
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
