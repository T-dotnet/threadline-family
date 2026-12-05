import ts from "typescript";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const rootArgument = process.argv.indexOf("--root");
const root = rootArgument >= 0 ? resolve(process.argv[rootArgument + 1]) : resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(resolve(root, path), "utf8");
const files = (folder, suffix) => readdirSync(resolve(root, folder), { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? files(`${folder}/${entry.name}`, suffix) : entry.name.endsWith(suffix) ? [`${folder}/${entry.name}`] : []).sort();
const parse = (path) => ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const stories = files("src/stories", ".stories.tsx");
const documented = new Set();
for (const path of stories) {
  const source = parse(path);
  const rendered = new Set();
  function findExamples(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) rendered.add(node.tagName.getText(source));
    // Storybook's component metadata renders args-only stories through the real master.
    if (ts.isPropertyAssignment(node) && node.name.getText(source) === "component" && ts.isIdentifier(node.initializer)) rendered.add(node.initializer.text);
    ts.forEachChild(node, findExamples);
  }
  findExamples(source);
  source.forEachChild((node) => {
    if (!ts.isImportDeclaration(node) || !node.moduleSpecifier.text.includes("/ui/")) return;
    const bindings = node.importClause?.namedBindings;
    if (bindings && ts.isNamedImports(bindings)) for (const element of bindings.elements) if (rendered.has(element.name.text)) documented.add((element.propertyName ?? element.name).text);
  });
}

const components = [];
for (const path of files("src/ui", ".tsx")) {
  parse(path).forEachChild((node) => {
    if (!node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)) return;
    if (ts.isFunctionDeclaration(node) && /^[A-Z]/.test(node.name?.text ?? "")) components.push({ name: node.name.text, path });
    if (ts.isVariableStatement(node)) for (const declaration of node.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name) && /^[A-Z]/.test(declaration.name.text)) components.push({ name: declaration.name.text, path });
    }
  });
}

const findings = components.filter((component) => !documented.has(component.name)).map((component) => ({ file: component.path, rule: "story-coverage", message: `${component.name} needs a Storybook example.` }));
const theme = read("src/ui/theme.css") + "\n" + read("src/styles.css");
const tokens = new Set([...theme.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]));
const colours = new Set([...tokens].filter((name) => name.startsWith("--color-")).map((name) => name.slice(8)));
const builtInColours = /^(?:white|black|transparent|current|inherit|none|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3})$/;
const protectedType = new Set(["RecordHeading", "RecordMetadata", "RecordText", "SectionHeading", "LabelValue"]);
const typeOverride = /^(?:font-|text-(?:xs|sm|base|lg|xl|[2-9]xl|heading|primary|text-primary|text-secondary)|leading-|tracking-)/;
const nonColour = /^(?:\[|\d|xs$|sm$|base$|lg$|xl$|[2-9]xl$|left$|right$|center$|justify$|start$|end$|balance$|pretty$|wrap$|nowrap$|normal$|solid$|dashed$|dotted$|double$|hidden$|offset-|collapse$|separate$)/;
const pages = [];
const passive = new Set(["div", "section", "article", "details", "form", "li", "ol", "ul"]);
function classStrings(node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text];
  if (ts.isTemplateExpression(node)) return [node.head.text, ...node.templateSpans.map((span) => span.literal.text), ...node.templateSpans.flatMap((span) => classStrings(span.expression))];
  const values = [];
  ts.forEachChild(node, (child) => { values.push(...classStrings(child)); });
  return values;
}

for (const path of files("src/app", ".tsx")) {
  const source = parse(path);
  const masters = new Set();
  source.forEachChild((node) => {
    if (!ts.isImportDeclaration(node)) return;
    if (node.moduleSpecifier.text.endsWith("/ui/card")) findings.push({ file: path, rule: "master-surface", message: "Import Section directly instead of compatibility Card aliases." });
    if (node.moduleSpecifier.text.includes("/ui/")) {
      const bindings = node.importClause?.namedBindings;
      if (bindings && ts.isNamedImports(bindings)) for (const element of bindings.elements) masters.add(element.name.text);
    }
  });
  let uses = 0;
  function visit(node, owner = "") {
    if (ts.isFunctionDeclaration(node)) owner = node.name?.text ?? owner;
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(source);
      const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
      if (tag === "details" && path !== "src/app/Shell.tsx") findings.push({ file: path, line, rule: "master-disclosure", message: "Use Disclosure for content accordions and its shared Story typography and right chevron." });
      if (["dt", "dd", "dl"].includes(tag)) findings.push({ file: path, line, rule: "master-data", message: "Use LabelValue and LabelValueList for read-only data and its spacing." });
      if (masters.has(tag)) uses++;
      if (["select", "textarea"].includes(tag)) findings.push({ file: path, line, rule: "master-field", message: `Use the shared ${tag === "select" ? "Select" : "Textarea"} component.` });
      if (tag === "input") {
        const type = node.attributes.properties.find((attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText(source) === "type")?.initializer;
        const value = type && ts.isStringLiteral(type) ? type.text : "text";
        if (!["file", "hidden", "range", "color"].includes(value)) findings.push({ file: path, line, rule: "master-field", message: "Use the shared Input, Checkbox or Radio component." });
      }
      const classes = node.attributes.properties.find((attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText(source) === "className")?.initializer;
      if (classes && !["EmailPreview", "SmsPreview"].includes(owner)) {
        for (const value of classStrings(classes)) {
          for (const utility of value.split(/\s+/)) {
            if (tag === "summary" && path !== "src/app/Shell.tsx" && (typeOverride.test(utility) || utility === "text-link")) findings.push({ file: path, line, rule: "master-disclosure-type", message: "Accordion labels use the shared Story record-title role. Keep typography in the master." });
            if (protectedType.has(tag) && typeOverride.test(utility)) findings.push({ file: path, line, rule: "master-type", message: `${tag} owns typography. Use a named variant instead of ${utility}.` });
            if (["SectionHeader", "SectionContent"].includes(tag) && /^(?:(?:sm|md|lg|xl):)?p[trblxy]?-/.test(utility)) findings.push({ file: path, line, rule: "master-spacing", message: `${tag} owns padding. Use a named density variant instead of ${utility}.` });
            const colourUtility = utility.split(":").at(-1).match(/^(bg|text|border|divide|ring|outline|fill|stroke|accent|caret|decoration)-(.+)$/);
            let colour = colourUtility?.[2].split("/")[0];
            if (colour && ["border", "divide"].includes(colourUtility[1])) colour = /^[trblxyse]$/.test(colour) ? undefined : colour.replace(/^[trblxyse]-/, "");
            if (colour && !nonColour.test(colour) && !builtInColours.test(colour) && !colours.has(colour)) findings.push({ file: path, line, rule: "undefined-colour", message: `${utility} does not resolve to a declared colour token.` });
            if (utility === "font-medium") findings.push({ file: path, line, rule: "unloaded-weight", message: "Inter 500 is not loaded. Use the approved regular or semibold role." });
          }
          // Account popovers are transient controls, not page content panels.
          if (value.includes("shadow-dropdown")) continue;
          const box = /(?:^|\s)rounded(?:-\S+)?(?:\s|$)/.test(value) && /(?:^|\s)border(?:\s|$)/.test(value) && /border-(?:divider|primary)/.test(value);
          if (box && passive.has(tag)) findings.push({ file: path, line, rule: "divider-surface", message: `${tag} uses an enclosed content panel. Use Section, Disclosure or divider rows.` });
          if (tag === "Section" && /(?:^|\s)border-primary\//.test(value)) findings.push({ file: path, line, rule: "divider-colour", message: "Section boundaries must use the shared divider token." });
          if (tag === "button" && /rounded-feature|shadow-(?:sm|md)/.test(value)) findings.push({ file: path, line, rule: "divider-action", message: "Content navigation must use divider rows rather than raised cards." });
        }
      }
    }
    if (ts.isStringLiteral(node) && /^#[\da-f]{3,8}$/i.test(node.text)) findings.push({ file: path, line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1, rule: "hardcoded-colour", message: "Move colour values into src/ui/theme.css." });
    ts.forEachChild(node, (child) => visit(child, owner));
  }
  visit(source);
  pages.push({ file: path, masterComponents: [...masters].sort(), masterUses: uses });
}

// Custom properties used by SVGs and preview chrome must resolve too.
for (const path of [...files("src/ui", ".tsx"), ...files("preview/ux", ".tsx")]) {
  const text = read(path);
  for (const match of text.matchAll(/var\((--[\w-]+)(?=[,)])/g)) {
    if (!tokens.has(match[1])) findings.push({ file: path, line: text.slice(0, match.index).split("\n").length, rule: "undefined-token", message: `${match[1]} is not declared.` });
  }
  for (const match of text.matchAll(/["'](#[\da-f]{3,8})["']/gi)) findings.push({ file: path, line: text.slice(0, match.index).split("\n").length, rule: "hardcoded-colour", message: "Move colour values into src/ui/theme.css." });
}

const unique = [...new Map(findings.map((finding) => [JSON.stringify(finding), finding])).values()];
const result = { componentCount: components.length, documentedCount: components.filter((component) => documented.has(component.name)).length, storyFiles: stories.length, pageModules: pages.length, findings: unique, pages };
if (process.argv.includes("--json")) console.log(JSON.stringify(result, null, 2));
else {
  console.log(`UI consistency: ${result.documentedCount}/${result.componentCount} master components documented; ${result.pageModules} application modules scanned.`);
  for (const finding of unique) console.error(`${finding.file}${finding.line ? `:${finding.line}` : ""} [${finding.rule}] ${finding.message}`);
  if (!unique.length) console.log("PASS: shared fields, data pairs, heading roles, spacing variants, colour tokens and rendered Storybook coverage.");
}
process.exitCode = unique.length ? 1 : 0;
