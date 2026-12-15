import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { ConferenciaNotaFiscal } from "./ConferenciaNotaFiscal";

function propsDeTeste(overrides = {}) {
  const historico = [
    { id: "hist1", name: "Ruffles Original 84g", arquivado: false, completedAt: Date.now() }
  ];

  const nota = {
    estabelecimento: { nome: "Mercado Teste", cnpj: "00.000.000/0001-00" },
    emissao: Date.now(),
    valorTotalDeclarado: 10.5
  };

  const correspondencias = [
    {
      itemNota: {
        nome: "BATATAS CHIPS 84G",
        codigo: "123",
        quantidade: 1,
        unidade: "UN",
        valorUnitario: 10.5,
        valorTotal: 10.5
      },
      sugestao: historico[0]
    }
  ];

  const categorias = [
    { slug: "mercado", nome: "Mercado", cor: "verde" },
    { slug: "farmacia", nome: "Farmácia", cor: "vermelho" }
  ];

  return {
    nota,
    correspondencias,
    historico,
    categorias,
    onConfirmar: vi.fn(),
    onCancelar: vi.fn(),
    ...overrides
  };
}

describe("ConferenciaNotaFiscal", () => {
  it("pede a categoria da nota, incluindo a opção Não especificado", () => {
    render(<ConferenciaNotaFiscal {...propsDeTeste()} />);
    expect(screen.getByRole("combobox", { name: /categoria da nota/i })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Não especificado" })).toBeInTheDocument();
  });

  it("mostra a sugestão de correspondência pré-selecionada pra cada item", () => {
    render(<ConferenciaNotaFiscal {...propsDeTeste()} />);
    expect(screen.getByText(/ruffles/i)).toBeInTheDocument(); // nome do histórico sugerido
  });

  it("ao confirmar, chama onConfirmar com a categoria escolhida e as decisões por item", () => {
    const onConfirmar = vi.fn();
    render(<ConferenciaNotaFiscal {...propsDeTeste({ onConfirmar })} />);

    fireEvent.change(screen.getByRole("combobox", { name: /categoria da nota/i }), {
      target: { value: "mercado" }
    });
    fireEvent.click(screen.getByRole("button", { name: /confirmar e salvar/i }));

    expect(onConfirmar).toHaveBeenCalledWith(
      expect.objectContaining({
        categoriaDaNota: expect.any(String),
        decisoesPorItem: expect.any(Array)
      })
    );
  });

  it("mostra um aviso visual quando duas linhas acabam com a mesma correspondência selecionada", () => {
    const historico = [
      { id: "hist1", name: "Ruffles Original 84g", arquivado: false, completedAt: Date.now() }
    ];
    const correspondencias = [
      {
        itemNota: {
          nome: "BATATAS CHIPS 84G",
          codigo: "123",
          quantidade: 1,
          unidade: "UN",
          valorUnitario: 10.5,
          valorTotal: 10.5
        },
        sugestao: historico[0]
      },
      {
        itemNota: {
          nome: "BATATAS CHIPS 84G",
          codigo: "123",
          quantidade: 1,
          unidade: "UN",
          valorUnitario: 10.5,
          valorTotal: 10.5
        },
        sugestao: historico[0]
      }
    ];

    render(<ConferenciaNotaFiscal {...propsDeTeste({ historico, correspondencias })} />);

    // Ambas as linhas compartilham matchId "hist1" -> ambas mostram o aviso.
    expect(screen.getAllByText(/mesmo item selecionado em outra linha/i)).toHaveLength(2);
  });

  it("não mostra aviso quando as correspondências são distintas (ou nenhuma)", () => {
    const historico = [
      { id: "hist1", name: "Ruffles Original 84g", arquivado: false, completedAt: Date.now() },
      { id: "hist2", name: "Doritos 60g", arquivado: false, completedAt: Date.now() }
    ];
    const correspondencias = [
      {
        itemNota: {
          nome: "BATATAS CHIPS 84G",
          codigo: "123",
          quantidade: 1,
          unidade: "UN",
          valorUnitario: 10.5,
          valorTotal: 10.5
        },
        sugestao: historico[0]
      },
      {
        itemNota: {
          nome: "DORITOS 60G",
          codigo: "456",
          quantidade: 1,
          unidade: "UN",
          valorUnitario: 5.29,
          valorTotal: 5.29
        },
        sugestao: historico[1]
      },
      {
        itemNota: {
          nome: "ITEM SEM CORRESPONDENCIA",
          codigo: "789",
          quantidade: 1,
          unidade: "UN",
          valorUnitario: 1,
          valorTotal: 1
        },
        sugestao: null
      }
    ];

    render(<ConferenciaNotaFiscal {...propsDeTeste({ historico, correspondencias })} />);

    expect(screen.queryByText(/mesmo item selecionado em outra linha/i)).not.toBeInTheDocument();
  });

  it("ao resolver a duplicidade escolhendo 'não corresponde' pra uma das linhas, o aviso desaparece de ambas", () => {
    const historico = [
      { id: "hist1", name: "Ruffles Original 84g", arquivado: false, completedAt: Date.now() }
    ];
    const correspondencias = [
      {
        itemNota: {
          nome: "BATATAS CHIPS 84G",
          codigo: "123",
          quantidade: 1,
          unidade: "UN",
          valorUnitario: 10.5,
          valorTotal: 10.5
        },
        sugestao: historico[0]
      },
      {
        itemNota: {
          nome: "BATATAS CHIPS 84G",
          codigo: "123",
          quantidade: 1,
          unidade: "UN",
          valorUnitario: 10.5,
          valorTotal: 10.5
        },
        sugestao: historico[0]
      }
    ];

    render(<ConferenciaNotaFiscal {...propsDeTeste({ historico, correspondencias })} />);
    expect(screen.getAllByText(/mesmo item selecionado em outra linha/i)).toHaveLength(2);

    const botoesNaoCorresponde = screen.getAllByRole("button", { name: /não corresponde/i });
    fireEvent.click(botoesNaoCorresponde[1]);

    expect(screen.queryByText(/mesmo item selecionado em outra linha/i)).not.toBeInTheDocument();
  });

  it("permite marcar um item como 'não corresponde a nenhum item'", () => {
    const onConfirmar = vi.fn();
    render(<ConferenciaNotaFiscal {...propsDeTeste({ onConfirmar })} />);

    fireEvent.click(screen.getByRole("button", { name: /não corresponde/i }));
    fireEvent.change(screen.getByRole("combobox", { name: /categoria da nota/i }), {
      target: { value: "mercado" }
    });
    fireEvent.click(screen.getByRole("button", { name: /confirmar e salvar/i }));

    // a decisão daquele item passa a ter matchId: null — verificar via onConfirmar como no teste acima
    expect(onConfirmar).toHaveBeenCalledWith(
      expect.objectContaining({
        decisoesPorItem: [expect.objectContaining({ matchId: null })]
      })
    );
  });
});
