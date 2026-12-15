import styles from "./ListaNaoEncontrada.module.css";

export function ListaNaoEncontrada() {
  return (
    <main className={styles.container}>
      <h1>Essa lista não existe</h1>
      <p>Peça o link certo pra quem te convidou.</p>
    </main>
  );
}
