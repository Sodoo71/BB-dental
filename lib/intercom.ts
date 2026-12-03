import { z } from "zod";

export const intercomTypes = [
  "PATIENT_ARRIVED",
  "CALL_NEXT",
  "XRAY_REQUEST",
  "DELAY_15",
  "HANDOFF_INVOICE",
] as const;

/**
 * Runtime validation for intercom requests. Prices and names are never taken
 * from the client: the server reads them from the database.
 */
export const intercomSchema = z
  .object({
    type: z.enum(intercomTypes),
    doctorId: z.string().uuid().optional(),
    patientId: z.string().uuid().optional(),
    appointmentId: z.string().uuid().optional(),
    serviceId: z.string().uuid().optional(),
    message: z.string().trim().max(300).optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strip()
  .superRefine((data, ctx) => {
    if (data.type === "HANDOFF_INVOICE" && !data.patientId)
      ctx.addIssue({
        code: "custom",
        path: ["patientId"],
        message: "Өвчтөн сонгоно уу.",
      });
  });
export type IntercomInput = z.infer<typeof intercomSchema>;

/** Invoice line for a handoff, priced only from the stored service. */
export function handoffInvoiceItem(service: {
  id: string;
  name: string;
  price: number;
  active: boolean;
}) {
  if (!service.active) return null;
  return {
    serviceId: service.id,
    description: service.name,
    quantity: 1,
    unitPrice: service.price,
  };
}
