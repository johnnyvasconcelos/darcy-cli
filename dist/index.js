#!/usr/bin/env node
import fs from "fs";
import readline from "readline";

const args = process.argv.slice(2);
const availableElements = [
  "cards",
  "carousel",
  "checklist",
  "component",
  "figure",
  "flex",
  "footer",
  "form",
  "grid",
  "hgroup",
  "image",
  "modal",
  "navbar",
  "text",
  "content",
  "topbar",
];

function createNode(token) {
  if (!token) return null;
  let target = token.split(/[.#:*+&]/)[0] || "div";
  let attrs = {};
  let multiplier = 1;

  if (token.includes("*")) {
    const multMatch = token.match(/\*([0-9]+)/);
    if (multMatch) multiplier = parseInt(multMatch[1], 10);
  }
  if (token.includes("#")) {
    const idMatch = token.match(/#([a-zA-Z0-9_-]+)/);
    if (idMatch) attrs.id = idMatch[1];
  }
  const classMatches = token.match(/\.([a-zA-Z0-9_-]+)/g);
  if (classMatches) {
    attrs.class = classMatches.map((c) => c.substring(1)).join(" ");
  }
  if (token.includes(":")) {
    const typeMatch = token.match(/:([a-zA-Z0-9_-]+)/);
    if (typeMatch) attrs.type = typeMatch[1];
  }

  return { target, attributes: attrs, multiplier, children: [] };
}

function parseCommandToAST(commandStr) {
  const parts = commandStr.trim().split(/\s+as\s+/);
  const mainPart = parts[0].split(/\s+/);
  const action = mainPart[0];
  const elementRaw = mainPart[1];

  if (!action || !elementRaw) return null;
  if (action !== "create" && action !== "edit") return null;

  let elementClean = "div";
  if (!elementRaw.startsWith(".") && !elementRaw.startsWith("#")) {
    elementClean = elementRaw.split(/[.#:]/)[0];
    if (!availableElements.includes(elementClean)) {
      console.error("Error: darcy element is not found.");
      return null;
    }
  }

  const root = createNode(elementRaw);
  root.action = action;
  root.target = elementClean;

  const childrenPart = parts[1];
  if (childrenPart) {
    const tokens = childrenPart.split(/(\s*[>&+]\s*)/);
    let currentParents = [root];
    let mode = ">";

    tokens.forEach((rawToken) => {
      const token = rawToken.trim();
      if (!token) return;

      if (token === ">" || token === "&" || token === "+") {
        mode = token;
        return;
      }

      const node = createNode(token);
      if (!node) return;

      if (mode === ">") {
        let nextParents = [];
        currentParents.forEach((parent) => {
          for (let i = 0; i < (parent.multiplier || 1); i++) {
            const clone = JSON.parse(JSON.stringify(node));
            parent.children.push(clone);
            nextParents.push(clone);
          }
        });
        currentParents = nextParents;
      } else if (mode === "+") {
        let nextParents = [];
        currentParents.forEach((currentBlock) => {
          let actualParent = root;
          const findParent = (current, targetNode) => {
            if (current.children.includes(targetNode)) return current;
            for (let child of current.children) {
              let p = findParent(child, targetNode);
              if (p) return p;
            }
            return null;
          };

          let pNode = findParent(root, currentBlock);
          if (pNode) actualParent = pNode;

          const clone = JSON.parse(JSON.stringify(node));
          actualParent.children.push(clone);
          nextParents.push(clone);
        });
        currentParents = nextParents;
      } else if (mode === "&") {
        const clone = JSON.parse(JSON.stringify(node));
        root.children.push(clone);
        currentParents = [clone];
      }
    });
  }

  return root;
}

function generateHTMLFromAST(node, framework = "") {
  if (!node) return "";

  let html = "";
  let tag = node.target;
  let attrStr = "";

  if (tag === "navbar") tag = "nav";
  if (
    ["topbar", "flex", "grid", "cards", "carousel", "component"].includes(tag)
  ) {
    tag = "div";
  }

  let finalClasses = [];
  if (node.target === "flex" || node.target === "grid") {
    finalClasses.push(node.target);
  }
  if (node.attributes.class) {
    finalClasses.push(node.attributes.class);
  }

  if (node.attributes.id) attrStr += ` id="${node.attributes.id}"`;
  if (finalClasses.length > 0) attrStr += ` class="${finalClasses.join(" ")}"`;
  if (node.attributes.type) attrStr += ` type="${node.attributes.type}"`;

  if (
    node.target === "form" &&
    (!node.children || node.children.length === 0)
  ) {
    if (framework === "tailwind") {
      return `\n<form class="max-w-md mx-auto bg-white p-6 rounded-lg shadow-md space-y-4 font-sans">\n  <div>\n    <label class="block text-sm font-medium text-gray-700 mb-1">Name</label>\n    <input type="text" placeholder="Type here..." class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm" />\n  </div>\n  <div>\n    <label class="block text-sm font-medium text-gray-700 mb-1">Quantity / Age</label>\n    <input type="number" placeholder="0" class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm" />\n  </div>\n  <button type="submit" class="w-full bg-indigo-600 text-white py-2 px-4 rounded-md hover:bg-indigo-700 font-medium transition-colors text-sm">\n    Submit\n  </button>\n</form>`;
    } else {
      const formClass = node.attributes.class
        ? finalClasses.join(" ")
        : "darcy__form darcy__form--white";
      return `\n<form class="${formClass}" method="POST" action=""${node.attributes.id ? ` id="${node.attributes.id}"` : ""}>\n  <div class="darcy__form__area">\n    <label class="darcy__form__label">Name</label>\n    <input type="text" placeholder="Type here..." class="darcy__form__input" />\n  </div>\n  <div>\n    <label class="darcy__form__label">Quantity / Age</label>\n    <input type="number" placeholder="0" class="darcy__form__input" />\n  </div>\n  <button type="submit" class="darcy__form__button">\n    Submit\n  </button>\n</form>`;
    }
  }

  if (
    node.target === "navbar" &&
    (!node.children || node.children.length === 0)
  ) {
    return `\n<nav${attrStr}>\n  <ul>\n    <li><a href="#">Home</a></li>\n  </ul>\n</nav>`;
  }

  const singleTags = ["input", "img", "br", "hr", "meta", "link"];
  const isSingle = singleTags.includes(tag);

  if (node.target === "form") {
    html = `\n<form${attrStr} method="POST" action="">`;
  } else {
    html = `\n<${tag}${attrStr}${isSingle ? " /" : ""}>`;
  }

  if (!isSingle) {
    if (node.children && node.children.length > 0) {
      node.children.forEach((child) => {
        html += generateHTMLFromAST(child, framework);
      });
    }
    html += `</${tag}>`;
  }

  return html;
}

function executeCommand(commandLine) {
  const ast = parseCommandToAST(commandLine);
  if (!ast) return;

  if (ast.action === "create") {
    const generatedHTML = generateHTMLFromAST(ast, "");

    if (!fs.existsSync("index.html")) {
      const baseTemplate = `<!DOCTYPE html>\n<html>\n<head>\n  <title>Darcy App</title>\n  <link rel="stylesheet" href="./assets/style/darcy.css" />\n</head>\n<body>\n  <div id="app"><!-- #DARCY END --></div>\n</body>\n</html>`;
      fs.writeFileSync("index.html", baseTemplate, "utf-8");
    }

    let currentFileContent = fs.readFileSync("index.html", "utf-8");
    const targetId = 'id="app"';
    const endAnchor = "<!-- #DARCY END -->";

    if (currentFileContent.includes(targetId)) {
      if (!currentFileContent.includes(endAnchor)) {
        currentFileContent = currentFileContent.replace(
          "</div>\n</body>",
          `<!-- #DARCY END --></div>\n</body>`,
        );
      }

      const insertionIndex = currentFileContent.indexOf(endAnchor);
      const before = currentFileContent.substring(0, insertionIndex);
      const after = currentFileContent.substring(insertionIndex);

      const updatedContent = before + generatedHTML + "\n  " + after;

      fs.writeFileSync("index.html", updatedContent, "utf-8");
      console.log(
        `Added ${ast.target === "div" && ast.attributes.class ? "." + ast.attributes.class.replace(/\s+/g, ".") : ast.target} into #app`,
      );
    } else {
      console.error("Error: div with id='app' not found in index.html");
    }
  }
}

function startREPL() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: "darcy> ",
  });

  console.log("Welcome to Darcy CLI Interactive Mode.");
  console.log("Type your commands directly. Type 'exit' to quit.\n");

  rl.prompt();

  rl.on("line", (line) => {
    const trimmed = line.trim();

    if (trimmed.toLowerCase() === "exit") {
      rl.close();
      return;
    }

    if (trimmed) {
      executeCommand(trimmed);
    }

    rl.prompt();
  }).on("close", () => {
    console.log("\nExiting Darcy Interactive Mode. Bye!");
    process.exit(0);
  });
}

const argsList = process.argv.slice(2);
if (argsList[0] === "start") {
  startREPL();
} else if (argsList.length > 0) {
  executeCommand(argsList.join(" "));
} else {
  console.log("Usage: darcy start (for interactive mode) or darcy [command]");
}
