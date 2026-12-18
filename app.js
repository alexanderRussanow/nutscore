import { calculateNutrition } from "./dist/nutri-score.js";
import { clearProducts, deleteProduct, listProducts, saveProduct } from "./product-store.js";

const form = document.querySelector("#nutrition-form");
const categoryField = form.elements.category;
const nutrients = document.querySelector("#nutrient-fields");
const waterOption = document.querySelector("#water-option");
const waterField = form.elements.isWater;
const waterHint = document.querySelector("#water-hint");
const resultPanel = document.querySelector("#result");
const formError = document.querySelector("#form-error");
const installButton = document.querySelector("#install-button");
const saveButton = document.querySelector("#save-product");
const saveMessage = document.querySelector("#save-message");
const productList = document.querySelector("#product-list");
const emptyProducts = document.querySelector("#empty-products");
const clearProductsButton = document.querySelector("#clear-products");
const storageError = document.querySelector("#storage-error");
const providerBadge = document.querySelector("#provider-badge");
const providerHelp = document.querySelector("#provider-help");
const cameraStage = document.querySelector("#camera-stage");
const cameraVideo = document.querySelector("#camera-video");
const cameraError = document.querySelector("#camera-error");
const photoStage = document.querySelector("#photo-stage");
const photoPreview = document.querySelector("#photo-preview");
const photoCaption = document.querySelector("#photo-caption");
const photoFile = document.querySelector("#photo-file");
const aiMessage = document.querySelector("#ai-message");
const readLabelButton = document.querySelector("#read-label");
let cameraStream = null;
let photoBlob = null;
let photoUrl = null;
let aiProviderReady = false;
let aiProviderName = null;
let extractedUnitBasis = null;
let extractedMetadata = null;
let lastExtractedValues = {};
const names = {
  energy: "Energy", energyFromSaturatedFat: "Energy from saturated fat", saturatedFat: "Saturated fat", saturatedFatRatio: "Saturated fat ratio",
  sugars: "Sugars", salt: "Salt", nonNutritiveSweetener: "Non-nutritive sweetener", protein: "Protein", fibre: "Fibre", fruitVegetableLegume: "Fruit, vegetables and legumes"
};
const gradeCopy = { A: "Highest grade in this category", B: "Very good within this category", C: "Mid-range within this category", D: "Lower grade within this category", E: "Lowest grade in this category" };
let pendingInstall = null;
let lastCalculated = null;

function apiUrl(path) {
  const configuredBase = document.querySelector('meta[name="ai-api-url"]')?.content.trim();
  return configuredBase ? new URL(path, configuredBase.endsWith("/") ? configuredBase : `${configuredBase}/`) : new URL(`./${path}`, document.baseURI);
}

async function updateAIStatus() {
  try {
    const response = await fetch(apiUrl("api/status"), { cache: "no-store" });
    const status = await response.json();
    aiProviderReady = status.aiEnabled === true;
    aiProviderName = status.provider;
  } catch {
    aiProviderReady = false;
    aiProviderName = null;
  }
  providerBadge.textContent = aiProviderReady ? `${aiProviderName === "google" ? "Google" : "OpenAI"} connected` : "AI not connected";
  providerBadge.className = `provider-badge${aiProviderReady ? " ready" : " offline"}`;
  providerHelp.hidden = aiProviderReady;
  readLabelButton.disabled = !aiProviderReady || !photoBlob;
  if (!aiProviderReady) aiMessage.textContent = "Camera works without AI. Connect Google or OpenAI on the server to read a photo; no image is sent while AI is disconnected.";
  else aiMessage.textContent = `Your photo stays on this device unless you tap “Read label with AI”. That sends it to ${aiProviderName === "google" ? "Google" : "OpenAI"} for extraction.`;
}

function stopCamera() {
  cameraStream?.getTracks().forEach(track => track.stop());
  cameraStream = null;
  cameraVideo.srcObject = null;
  cameraStage.hidden = true;
  photoStage.hidden = !photoBlob;
}

async function openCamera() {
  cameraError.hidden = true;
  if (!navigator.mediaDevices?.getUserMedia) {
    cameraError.textContent = "Live camera needs an HTTPS app address. You can still choose or take a photo below.";
    cameraError.hidden = false;
    return;
  }
  try {
    stopCamera();
    cameraStream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } } });
    cameraVideo.srcObject = cameraStream;
    cameraStage.hidden = false;
    photoStage.hidden = true;
    await cameraVideo.play();
  } catch (error) {
    cameraError.textContent = error.name === "NotAllowedError" ? "Camera access was denied. Allow camera access in your browser settings or choose a photo." : "Could not open the camera. Choose a photo instead.";
    cameraError.hidden = false;
    stopCamera();
  }
}

function shrinkPhoto(source, width, height) {
  return new Promise((resolve, reject) => {
    const scale = Math.min(1, 2000 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext("2d", { alpha: false }).drawImage(source, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not prepare this photo.")), "image/jpeg", 0.88);
  });
}

function setPhoto(blob) {
  if (blob.size > 8 * 1024 * 1024) {
    cameraError.textContent = "This photo is still too large to read. Try a closer, smaller photo.";
    cameraError.hidden = false;
    return;
  }
  clearExtractionSuggestions(false);
  if (photoUrl) URL.revokeObjectURL(photoUrl);
  photoBlob = blob;
  photoUrl = URL.createObjectURL(blob);
  photoPreview.src = photoUrl;
  photoCaption.textContent = `Photo ready (${Math.round(blob.size / 1024)} KB). Check that the values and units are readable.`;
  photoStage.hidden = false;
  cameraStage.hidden = true;
  readLabelButton.disabled = !aiProviderReady;
  cameraError.hidden = true;
}

document.querySelector("#open-camera").addEventListener("click", openCamera);
document.querySelector("#close-camera").addEventListener("click", stopCamera);
document.querySelector("#take-photo").addEventListener("click", async () => {
  if (!cameraVideo.videoWidth || !cameraVideo.videoHeight) return;
  try { setPhoto(await shrinkPhoto(cameraVideo, cameraVideo.videoWidth, cameraVideo.videoHeight)); stopCamera(); }
  catch { cameraError.textContent = "Could not capture this photo. Try again or choose an image."; cameraError.hidden = false; }
});
photoFile.addEventListener("change", async () => {
  const file = photoFile.files?.[0];
  photoFile.value = "";
  if (!file) return;
  if (!file.type.startsWith("image/") || file.size > 20 * 1024 * 1024) {
    cameraError.textContent = "Choose an image file under 20 MB.";
    cameraError.hidden = false;
    return;
  }
  try {
    const image = new Image();
    const sourceUrl = URL.createObjectURL(file);
    try {
      image.src = sourceUrl;
      await image.decode();
      const compressed = await shrinkPhoto(image, image.naturalWidth, image.naturalHeight);
      setPhoto(compressed);
    } finally { URL.revokeObjectURL(sourceUrl); }
  } catch {
    cameraError.textContent = "Could not open that image. Choose a JPEG, PNG, or WebP photo.";
    cameraError.hidden = false;
  }
});
document.querySelector("#replace-photo").addEventListener("click", () => {
  clearExtractionSuggestions(true);
  openCamera();
});

function applyExtraction(extraction) {
  clearExtractionSuggestions(false);
  extractedUnitBasis = extraction.unitBasis;
  extractedMetadata = { confidence: extraction.confidence, evidence: extraction.evidence, provider: aiProviderName };
  const unitText = extraction.unitBasis === "per100ml" ? "per 100 ml" : extraction.unitBasis === "per100g" ? "per 100 g" : "not per 100 g/ml";
  const categoryText = extraction.categoryCandidate ? ` Category suggestion: ${categoryName(extraction.categoryCandidate)} (${Math.round(extraction.categoryConfidence * 100)}%).` : "";
  const warnings = [...extraction.warnings];
  if (extraction.unitBasis === "perPortion" || extraction.unitBasis === "unknown") warnings.unshift("The photo does not show a clear per-100 g or per-100 ml basis. Confirm a suitable panel before calculating.");
  document.querySelectorAll(".ai-field-note").forEach(note => note.remove());
  if (extraction.unitBasis === "per100g" || extraction.unitBasis === "per100ml") {
    for (const [field, value] of Object.entries(extraction.values)) {
      if (value === null) continue;
      form.elements[field].value = String(value);
      lastExtractedValues[field] = String(value);
      const wrapper = form.elements[field].closest(".field");
      const note = document.createElement("small");
      const confidence = extraction.confidence[field] ?? 0;
      note.className = `ai-field-note${confidence < 0.75 ? " low-confidence" : ""}`;
      note.textContent = `AI suggestion · ${Math.round(confidence * 100)}% confidence${extraction.evidence[field] ? ` · “${extraction.evidence[field]}”` : ""}`;
      note.dataset.confidence = String(confidence);
      note.dataset.suggestedValue = String(value);
      wrapper.append(note);
    }
    if (extraction.productName && !document.querySelector("#product-name").value.trim()) document.querySelector("#product-name").value = extraction.productName;
  }
  const warningBox = document.querySelector("#extraction-warning");
  warningBox.replaceChildren();
  if (warnings.length) {
    warningBox.textContent = warnings.join(" ");
    warningBox.hidden = false;
  } else warningBox.hidden = true;
  const basisMessage = extraction.unitBasis === "per100ml" ? " Select Beverage before scoring." : extraction.unitBasis === "per100g" ? " Confirm the category before scoring." : " Do not use these as per-100 values.";
  aiMessage.textContent = `AI filled candidate values from a ${unitText} panel.${basisMessage}${categoryText} Check every field and correct it before calculating.`;
  document.querySelector("#discard-extraction").hidden = false;
  document.querySelector("#form-title").scrollIntoView({ behavior: "smooth", block: "start" });
}

function clearExtractionSuggestions(clearPhoto = false) {
  for (const [field, suggested] of Object.entries(lastExtractedValues)) {
    if (form.elements[field].value === suggested) form.elements[field].value = "";
  }
  lastExtractedValues = {};
  document.querySelectorAll(".ai-field-note").forEach(note => note.remove());
  const warningBox = document.querySelector("#extraction-warning");
  warningBox.replaceChildren();
  warningBox.hidden = true;
  document.querySelector("#discard-extraction").hidden = true;
  extractedUnitBasis = null;
  extractedMetadata = null;
  if (clearPhoto) {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = null;
    photoBlob = null;
    photoPreview.removeAttribute("src");
    photoStage.hidden = true;
    readLabelButton.disabled = true;
  }
}
document.querySelector("#discard-extraction").addEventListener("click", () => {
  clearExtractionSuggestions();
  aiMessage.textContent = "AI suggestions cleared. Enter values from a per-100 g or per-100 ml nutrition panel manually.";
});

readLabelButton.addEventListener("click", async () => {
  if (!photoBlob || !aiProviderReady) return;
  readLabelButton.disabled = true;
  readLabelButton.textContent = "Reading label…";
  aiMessage.textContent = `Sending this photo to ${aiProviderName === "google" ? "Google" : "OpenAI"}. The AI suggestion must be reviewed before scoring.`;
  try {
    const imageDataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("Could not prepare the photo for reading."));
      reader.readAsDataURL(photoBlob);
    });
    const response = await fetch(apiUrl("api/labels/extract"), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageDataUrl })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Could not read the label.");
    applyExtraction(result);
  } catch (error) {
    aiMessage.textContent = error instanceof Error ? error.message : "Could not read this photo. Try again.";
  } finally {
    readLabelButton.disabled = !aiProviderReady;
    readLabelButton.textContent = "Read label with AI";
  }
});
window.addEventListener("pagehide", stopCamera);

function syncCategory() {
  const category = categoryField.value;
  const isDrink = category === "beverage";
  const isFats = category === "fats_oils_nuts_seeds";
  const isWater = isDrink && waterField.checked;
  document.querySelector("#unit-chip").textContent = isDrink ? "per 100 ml" : "per 100 g";
  waterOption.hidden = !isDrink;
  waterHint.hidden = !isWater;
  nutrients.disabled = isWater;
  form.elements.energyKj.required = !isFats && !isWater;
  form.elements.totalFatG.required = isFats && !isWater;
  form.elements.saturatedFatG.required = !isWater;
  form.elements.sugarsG.required = !isWater;
  form.elements.saltG.required = !isWater;
  document.querySelector('[data-required-for="energyKj"]').hidden = isFats || isWater;
  document.querySelector('[data-required-for="totalFatG"]').hidden = !isFats || isWater;
  document.querySelector('[data-required-for="saturatedFatG"]').hidden = isWater;
  document.querySelector('[data-required-for="sugarsG"]').hidden = isWater;
  document.querySelector('[data-required-for="saltG"]').hidden = isWater;
  document.querySelector("#sweetener-option").hidden = !isDrink;
  if (!isDrink) form.elements.containsNonNutritiveSweetener.checked = false;
  document.querySelectorAll(".unit-chip, .field .unit-label").forEach(el => { el.textContent = isDrink ? "per 100 ml" : "per 100 g"; });
}

function addPointRows(target, points) {
  target.replaceChildren();
  for (const [key, value] of Object.entries(points ?? {})) {
    const row = document.createElement("li");
    const label = document.createElement("span");
    const amount = document.createElement("strong");
    label.textContent = names[key] ?? key;
    amount.textContent = String(value);
    row.append(label, amount);
    target.append(row);
  }
  if (!Object.keys(points ?? {}).length) {
    const row = document.createElement("li");
    row.textContent = "No points available";
    target.append(row);
  }
}

function showResult(result, productName) {
  resultPanel.hidden = false;
  document.querySelector("#grade-letter").textContent = result.grade ?? "—";
  const mark = document.querySelector("#grade-mark");
  mark.className = `grade-mark${result.grade ? ` grade-${result.grade.toLowerCase()}` : ""}`;
  mark.setAttribute("aria-label", result.grade ? `Nutrition grade ${result.grade}` : "No nutrition grade available");
  document.querySelector("#score-value").textContent = result.score100 ?? "—";
  document.querySelector("#grade-description").textContent = result.grade ? gradeCopy[result.grade] : "A grade is unavailable for this entry.";
  const name = productName.trim();
  const productTitle = document.querySelector("#product-result-name");
  productTitle.textContent = name;
  productTitle.hidden = !name;

  const status = document.querySelector("#status-banner");
  const statusMessages = {
    verified: "Complete scoring data was provided and passed basic checks. This does not verify the label source.",
    provisional: "This is a partial result. Some optional scoring values were missing, so the final grade may change.",
    insufficient_data: "There is not enough valid information to calculate a nutrition result. Review the fields below."
  };
  status.className = `status-banner${result.status === "provisional" ? " provisional" : result.status === "insufficient_data" ? " insufficient" : ""}`;
  status.textContent = statusMessages[result.status];

  const hasResult = result.rawScore !== undefined;
  document.querySelector("#result-details").hidden = !hasResult;
  const errors = document.querySelector("#result-errors");
  errors.hidden = !result.errors.length;
  errors.replaceChildren();
  if (result.errors.length) {
    const list = document.createElement("ul");
    for (const message of result.errors) {
      const item = document.createElement("li");
      item.textContent = message;
      list.append(item);
    }
    errors.append(list);
  }

  if (hasResult) {
    document.querySelector("#raw-score").textContent = `Reference raw score: ${result.rawScore} · Algorithm ${result.algorithmVersion}`;
    addPointRows(document.querySelector("#negative-points"), result.negativePoints);
    addPointRows(document.querySelector("#positive-points"), result.positivePoints);
    document.querySelector("#negative-total").textContent = String(Object.values(result.negativePoints ?? {}).reduce((sum, value) => sum + value, 0));
    document.querySelector("#positive-total").textContent = String(Object.values(result.positivePoints ?? {}).reduce((sum, value) => sum + value, 0));
    const explanationList = document.querySelector("#explanations");
    explanationList.replaceChildren();
    for (const message of result.explanations) {
      const item = document.createElement("li");
      item.textContent = message;
      explanationList.append(item);
    }
  }
  resultPanel.scrollIntoView({ behavior: "smooth", block: "start" });
}

categoryField.addEventListener("change", () => { syncCategory(); resultPanel.hidden = true; });
waterField.addEventListener("change", () => { syncCategory(); resultPanel.hidden = true; });
form.addEventListener("input", () => { formError.hidden = true; });
form.addEventListener("input", event => {
  const field = event.target;
  const note = field.closest?.(".field")?.querySelector(".ai-field-note");
  if (note && note.dataset.suggestedValue !== field.value) note.textContent = `Edited by you · AI confidence was ${Math.round(Number(note.dataset.confidence) * 100)}%`;
});
form.addEventListener("submit", event => {
  event.preventDefault();
  formError.hidden = true;
  if (extractedUnitBasis === "per100ml" && categoryField.value !== "beverage") {
    formError.textContent = "This photo shows values per 100 ml. Choose Beverage before calculating.";
    formError.hidden = false;
    categoryField.focus();
    return;
  }
  if (extractedUnitBasis === "per100g" && categoryField.value === "beverage") {
    formError.textContent = "This photo shows values per 100 g. Choose a food category before calculating.";
    formError.hidden = false;
    categoryField.focus();
    return;
  }
  if (extractedUnitBasis === "perPortion" || extractedUnitBasis === "unknown") {
    formError.textContent = "The photo is not clearly based on 100 g or 100 ml. Discard these suggestions and enter per-100 values manually.";
    formError.hidden = false;
    return;
  }
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  const productName = String(data.get("productName") ?? "");
  const input = { category: categoryField.value };
  for (const field of ["energyKj", "totalFatG", "saturatedFatG", "sugarsG", "carbohydratesG", "proteinG", "saltG", "fibreG", "fruitVegetableLegumePercent"]) {
    const value = data.get(field);
    if (value !== null && value !== "") input[field] = Number(value);
  }
  input.containsNonNutritiveSweetener = form.elements.containsNonNutritiveSweetener.checked;
  input.isWater = form.elements.isWater.checked;
  const result = calculateNutrition(input);
  lastCalculated = { name: productName, category: categoryField.value, nutrients: input, result, source: extractedMetadata ? "ai_extracted_user_confirmed" : "manual_entry", extraction: extractedMetadata };
  saveButton.hidden = result.rawScore === undefined;
  saveMessage.textContent = "";
  showResult(result, productName);
});

function categoryName(category) {
  return ({ general_food: "Food", cheese: "Cheese", red_meat: "Red meat", fats_oils_nuts_seeds: "Fats, oils, nuts and seeds", beverage: "Beverage" })[category] ?? category;
}

async function refreshProducts() {
  try {
    const records = await listProducts();
    productList.replaceChildren();
    emptyProducts.hidden = records.length > 0;
    clearProductsButton.hidden = records.length === 0;
    for (const record of records) {
      const row = document.createElement("li");
      const info = document.createElement("div");
      info.className = "product-info";
      const name = document.createElement("strong");
      name.textContent = record.name;
      const meta = document.createElement("small");
      meta.textContent = `${categoryName(record.category)} · Saved ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(record.savedAt))}`;
      info.append(name, meta);

      const actions = document.createElement("div");
      actions.className = "product-actions";
      const grade = document.createElement("span");
      grade.className = "product-grade";
      grade.textContent = record.result.grade ? `Grade ${record.result.grade}` : "No grade";
      const load = document.createElement("button");
      load.type = "button";
      load.textContent = "Edit";
      load.setAttribute("aria-label", `Edit ${record.name}`);
      load.addEventListener("click", () => {
        document.querySelector("#product-name").value = record.name === "Unnamed product" ? "" : record.name;
        categoryField.value = record.category;
        for (const field of ["energyKj", "totalFatG", "saturatedFatG", "sugarsG", "carbohydratesG", "proteinG", "saltG", "fibreG", "fruitVegetableLegumePercent"]) {
          form.elements[field].value = record.nutrients[field] ?? "";
        }
        form.elements.containsNonNutritiveSweetener.checked = record.nutrients.containsNonNutritiveSweetener === true;
        waterField.checked = record.nutrients.isWater === true;
        syncCategory();
        resultPanel.hidden = true;
        document.querySelector("#form-title").scrollIntoView({ behavior: "smooth", block: "start" });
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Delete";
      remove.setAttribute("aria-label", `Delete ${record.name}`);
      remove.addEventListener("click", async () => {
        try { await deleteProduct(record.id); await refreshProducts(); }
        catch (error) { showStorageError(error); }
      });
      actions.append(grade, load, remove);
      row.append(info, actions);
      productList.append(row);
    }
  } catch (error) {
    showStorageError(error);
  }
}

function showStorageError(error) {
  storageError.textContent = error instanceof Error ? error.message : "Could not access local product storage.";
  storageError.hidden = false;
}

saveButton.addEventListener("click", async () => {
  if (!lastCalculated) return;
  saveButton.disabled = true;
  try {
    const saved = await saveProduct(lastCalculated);
    saveMessage.textContent = `${saved.name} saved on this device.`;
    storageError.hidden = true;
    await refreshProducts();
  } catch (error) { showStorageError(error); }
  finally { saveButton.disabled = false; }
});

clearProductsButton.addEventListener("click", async () => {
  if (!window.confirm("Delete all saved products from this device?")) return;
  try { await clearProducts(); storageError.hidden = true; await refreshProducts(); }
  catch (error) { showStorageError(error); }
});

document.querySelector("#edit-button").addEventListener("click", () => {
  resultPanel.hidden = true;
  document.querySelector("#form-title").scrollIntoView({ behavior: "smooth", block: "start" });
});

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  pendingInstall = event;
  installButton.hidden = false;
});
installButton.addEventListener("click", async () => {
  if (!pendingInstall) return;
  await pendingInstall.prompt();
  pendingInstall = null;
  installButton.hidden = true;
});

syncCategory();
refreshProducts();
updateAIStatus();
if ("serviceWorker" in navigator) navigator.serviceWorker.register(new URL("service-worker.js", import.meta.url)).catch(() => {});
