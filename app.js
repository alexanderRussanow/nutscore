import { calculateNutrition } from "/dist/nutri-score.js";
import { clearProducts, deleteProduct, listProducts, saveProduct } from "/product-store.js";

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
const names = {
  energy: "Energy", energyFromSaturatedFat: "Energy from saturated fat", saturatedFat: "Saturated fat", saturatedFatRatio: "Saturated fat ratio",
  sugars: "Sugars", salt: "Salt", nonNutritiveSweetener: "Non-nutritive sweetener", protein: "Protein", fibre: "Fibre", fruitVegetableLegume: "Fruit, vegetables and legumes"
};
const gradeCopy = { A: "Highest grade in this category", B: "Very good within this category", C: "Mid-range within this category", D: "Lower grade within this category", E: "Lowest grade in this category" };
let pendingInstall = null;
let lastCalculated = null;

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
form.addEventListener("submit", event => {
  event.preventDefault();
  formError.hidden = true;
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
  lastCalculated = { name: productName, category: categoryField.value, nutrients: input, result };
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
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/service-worker.js").catch(() => {});
