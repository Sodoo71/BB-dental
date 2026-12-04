import type { Field } from "../ui";

export function patientFields(includeClinicalInfo: boolean): Field[] {
  return [
    {
      key: "name",
      label: "Овог нэр",
      required: true,
      section: "Үндсэн мэдээлэл",
      maxLength: 200,
    },
    {
      key: "phone",
      label: "Утасны дугаар",
      type: "tel",
      required: true,
      section: "Үндсэн мэдээлэл",
      hint: "8 оронтой дугаар оруулна уу.",
      maxLength: 8,
    },
    {
      key: "birthDate",
      label: "Төрсөн огноо",
      type: "date",
      section: "Үндсэн мэдээлэл",
      hint: "Насанд хүрээгүй өвчтөн бол асран хамгаалагчийн мэдээллийг бөглөнө.",
    },
    {
      key: "gender",
      label: "Хүйс",
      type: "select",
      section: "Үндсэн мэдээлэл",
      options: [
        { value: "MALE", label: "Эрэгтэй" },
        { value: "FEMALE", label: "Эмэгтэй" },
        { value: "OTHER", label: "Бусад" },
      ],
    },
    {
      key: "guardianName",
      label: "Асран хамгаалагчийн нэр",
      section: "Холбоо барих мэдээлэл",
    },
    {
      key: "guardianPhone",
      label: "Асран хамгаалагчийн утас",
      type: "tel",
      section: "Холбоо барих мэдээлэл",
      hint: "Бөглөсөн бол 8 оронтой дугаар оруулна уу.",
      maxLength: 8,
    },
    {
      key: "address",
      label: "Гэрийн хаяг",
      type: "textarea",
      section: "Холбоо барих мэдээлэл",
    },
    ...(includeClinicalInfo
      ? [
          {
            key: "allergies",
            label: "Харшил",
            type: "textarea" as const,
            section: "Эмнэлгийн мэдээлэл",
            hint: "Эм, бодис болон бусад харшлын мэдээлэл.",
          },
          {
            key: "medicalHistory",
            label: "Өвчний түүх",
            type: "textarea" as const,
            section: "Эмнэлгийн мэдээлэл",
            hint: "Онош, архаг өвчин болон эмчид хэлэх шаардлагатай түүх.",
          },
        ]
      : []),
  ];
}
