import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ConnectionStatus } from "./ConnectionStatus";

describe("ConnectionStatus", () => {
  it("mostra Online quando conectado", () => {
    render(<ConnectionStatus connected={true} />);
    expect(screen.getByText("Online")).toBeInTheDocument();
  });

  it("mostra Sem conexão quando desconectado", () => {
    render(<ConnectionStatus connected={false} />);
    expect(screen.getByText(/sem conexão/i)).toBeInTheDocument();
  });

  it("mostra Conectando quando ainda não sabe", () => {
    render(<ConnectionStatus connected={null} />);
    expect(screen.getByText(/conectando/i)).toBeInTheDocument();
  });
});
