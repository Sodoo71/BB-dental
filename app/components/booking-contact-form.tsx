"use client";
import { useState, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { normalizePhone } from "@/lib/domain";
import { bookingContactSchema, type BookingContact } from "@/lib/patient-demographics";

const blank: BookingContact = {
  name: "",
  phone: "",
  birthDate: "",
  gender: "",
  guardianName: "",
  guardianPhone: "",
};

export default function BookingContactForm({
  summary,
  onBack,
  onSubmit,
}: {
  summary: ReactNode;
  onBack: () => void;
  onSubmit: (data: BookingContact & { note: string }) => Promise<void>;
}) {
  const [contact, setContact] = useState<BookingContact>(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="booking-contact-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const parsed = bookingContactSchema.safeParse({
          ...contact,
          phone: normalizePhone(contact.phone),
        });
        if (!parsed.success) {
          setError(parsed.error.issues[0].message);
          return;
        }
        setBusy(true);
        setError("");
        try {
          await onSubmit({ ...parsed.data, note: "" });
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3>Захиалгаа баталгаажуулах</h3>
      <p className="booking-contact-intro">Нэр, утасны дугаараа оруулна уу.</p>
      {summary}
      <fieldset disabled={busy} className="booking-contact-fields">
        <div className="public-booking-fields">
          <label>
            Таны нэр <span aria-hidden="true">*</span>
            <input
              aria-label="Таны нэр"
              autoComplete="name"
              required
              minLength={2}
              maxLength={100}
              value={contact.name}
              onChange={(e) => setContact((current) => ({ ...current, name: e.target.value }))}
            />
          </label>
          <label>
            Утасны дугаар <span aria-hidden="true">*</span>
            <input
              type="tel"
              aria-label="Утасны дугаар"
              autoComplete="tel"
              inputMode="tel"
              required
              pattern="[0-9 +\\-]{8,15}"
              placeholder="8 оронтой утас"
              value={contact.phone}
              onChange={(e) => setContact((current) => ({ ...current, phone: e.target.value }))}
            />
          </label>
        </div>
        {error && <p role="alert">{error}</p>}
        <p className="booking-privacy-note">Захиалгыг баталгаажуулахад мэдээллийг ашиглана.</p>
        <div className="booking-navigation">
          <button type="button" onClick={onBack}>
            <ArrowLeft size={16} /> Буцах
          </button>
          <button type="submit" className="button" disabled={busy}>
            {busy ? "Бүртгэж байна…" : "Цаг баталгаажуулах"}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
