/** @type {import('next').NextConfig} */
const nextConfig = {
  // Gera um site 100% estático em out/ — a Netlify só serve arquivos,
  // sem nenhuma função serverless. Ver decisão 1 da spec do deploy.
  output: "export"
};

export default nextConfig;
