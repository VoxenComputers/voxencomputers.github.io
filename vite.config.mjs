import tailwind from "@tailwindcss/vite";
export default {
  build: { rollupOptions: { input: ["index.html", "builder.html", "admin.html"] } },
  plugins: [tailwind()],
  server: {
    fs: { deny: ["**/private/**", "**/.tools/**", "**/.git/**", "**/.env*"] },
  },
};
