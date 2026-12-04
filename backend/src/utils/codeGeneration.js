const MAX_GENERATED_FILES = 8;
const MAX_FILENAME_LENGTH = 180;
const MAX_DESCRIPTION_LENGTH = 500;
const MAX_CODE_LENGTH = 20_000;
const ALLOWED_LANGUAGES = new Set([
  "bash", "css", "html", "java", "javascript", "jsx", "json",
  "markdown", "python", "sql", "text", "typescript", "tsx", "yaml",
]);

export const normalizeGeneratedFiles = (files) => {
  if (!Array.isArray(files) || files.length === 0) {
    throw new Error("The AI response did not contain any files.");
  }

  if (files.length > MAX_GENERATED_FILES) {
    throw new Error(`The AI response exceeded the ${MAX_GENERATED_FILES}-file limit.`);
  }

  return files.map((file, index) => {
    if (!file || typeof file !== "object" || Array.isArray(file)) {
      throw new Error(`Generated file ${index + 1} is invalid.`);
    }

    const filename = typeof file.filename === "string"
      ? file.filename.trim().replace(/\\/g, "/")
      : "";
    const segments = filename.split("/");

    if (
      !filename ||
      filename.length > MAX_FILENAME_LENGTH ||
      filename.startsWith("/") ||
      filename.includes(":") ||
      /[\u0000-\u001f]/.test(filename) ||
      segments.some((segment) => !segment || segment === "." || segment === "..")
    ) {
      throw new Error(`Generated file ${index + 1} has an unsafe filename.`);
    }

    if (typeof file.code !== "string" || !file.code.trim() || file.code.length > MAX_CODE_LENGTH) {
      throw new Error(`Generated file ${filename} contains invalid or oversized code.`);
    }

    const description = typeof file.description === "string"
      ? file.description.trim().slice(0, MAX_DESCRIPTION_LENGTH)
      : "Generated starter implementation";
    const requestedLanguage = typeof file.language === "string"
      ? file.language.trim().toLowerCase()
      : "text";
    const language = ALLOWED_LANGUAGES.has(requestedLanguage)
      ? requestedLanguage
      : "text";

    return {
      filename,
      description,
      language,
      code: file.code,
    };
  });
};
