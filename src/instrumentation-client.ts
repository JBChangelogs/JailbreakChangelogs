import { installTranslationResilience } from "translation-resilience";

try {
  installTranslationResilience();
} catch (error) {
  console.warn("Failed to initialize translation resilience:", error);
}
