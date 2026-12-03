// Lê todas as linhas em blocos. A consulta precisa de .order() por uma coluna única (ex.: id),
// senão linhas podem repetir ou sumir entre um bloco e outro.
export async function lerTudo<T>(
  pagina: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  tamanho = 1000,
): Promise<T[]> {
  const todas: T[] = [];
  for (let de = 0; ; de += tamanho) {
    const { data, error } = await pagina(de, de + tamanho - 1);
    if (error) throw error;
    todas.push(...(data ?? []));
    if (!data || data.length < tamanho) return todas;
  }
}
