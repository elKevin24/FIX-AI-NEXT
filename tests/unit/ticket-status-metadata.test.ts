import { describe, it, expect, vi } from "vitest";

const getTicketByIdMock = vi.fn();

vi.mock("@/lib/actions", () => ({
    getTicketById: (...args: unknown[]) => getTicketByIdMock(...args),
}));

vi.mock("@/components/tickets/TicketStatusCard", () => ({
    default: () => null,
}));

// Issue #123: la metadata de /tickets/status/[id] es genérica y no indexable.
// Nunca debe exponer título/status reales del ticket, ni consultar la DB.
describe("TicketStatusPage generateMetadata (#123)", () => {
    it("retorna robots noindex y texto generico sin datos del ticket", async () => {
        const { generateMetadata } = await import(
            "@/app/(app)/tickets/status/[id]/page"
        );

        const metadata = await generateMetadata();

        expect(metadata.robots).toMatchObject({
            index: false,
            follow: false,
            nocache: true,
        });
        expect(metadata.title).toContain("Estado de tu reparación");
        expect(metadata.description).not.toContain("SAT-");
        expect(metadata.openGraph?.title).toContain("Estado de tu reparación");
        // Sin doble consulta a BD ni doble rate-limit (antes: metadata + page).
        expect(getTicketByIdMock).not.toHaveBeenCalled();
    });
});
