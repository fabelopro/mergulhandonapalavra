import { useState } from 'react';

/**
 * Placeholder honesto da ilha React do app.
 *
 * É aqui que entra, tela a tela, o app interativo atual (React + TS):
 * Início, Bíblia, Biblioteca, Clube e Missões — com Aprender dentro do Clube.
 * Por enquanto só prova que a ilha hidrata e que o design kit v2 se aplica.
 */
export default function AppShell() {
  const [count, setCount] = useState(0);

  return (
    <section
      style={{
        background: '#ffffff',
        border: '1px solid #e1e8f2',
        borderRadius: 18,
        padding: 20,
        maxWidth: 560,
      }}
    >
      <p
        style={{
          margin: 0,
          fontSize: 11,
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          fontWeight: 700,
          color: '#1d4ed8',
        }}
      >
        App · esqueleto
      </p>
      <h1 style={{ margin: '6px 0 8px', fontSize: 22, color: '#071a3a' }}>
        A ilha React está viva
      </h1>
      <p style={{ margin: 0, color: '#47566b', lineHeight: 1.55 }}>
        As telas do Mergulhando ainda serão portadas para cá. Este contador só
        confirma a hidratação no navegador: <strong>{count}</strong>
      </p>
      <button
        type="button"
        onClick={() => setCount((value) => value + 1)}
        style={{
          marginTop: 16,
          minHeight: 44,
          padding: '0 18px',
          borderRadius: 14,
          border: 0,
          background: '#1d4ed8',
          color: '#fff',
          fontWeight: 700,
          fontSize: 15,
          cursor: 'pointer',
        }}
      >
        Testar interação
      </button>
    </section>
  );
}
