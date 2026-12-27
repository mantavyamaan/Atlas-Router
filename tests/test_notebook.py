"""The notebook must hold the same code as ATLAS_Router_V2.py."""
import ast
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def definitions(source):
    """Every function, class and constant of a piece of code, by name."""
    found = {}
    for node in ast.parse(source).body:
        if isinstance(node, (ast.FunctionDef, ast.ClassDef)):
            names = [node.name]
        elif isinstance(node, (ast.Assign, ast.AnnAssign)):
            targets = node.targets if isinstance(node, ast.Assign) else [node.target]
            names = [t.id for t in targets if isinstance(t, ast.Name)]
        else:
            continue
        found.update(dict.fromkeys(names, ast.dump(node)))
    return found


class Notebook(unittest.TestCase):
    def test_same_code(self):
        cells = json.loads((ROOT / "ATLAS_Router.ipynb").read_text(encoding="utf-8"))["cells"]
        notebook = definitions("\n".join("".join(c["source"]) for c in cells if c["cell_type"] == "code"))
        script = definitions((ROOT / "ATLAS_Router_V2.py").read_text(encoding="utf-8"))
        del script["run_demo"]  # the notebook has the scenarios in a cell of its own
        for name, code in script.items():
            self.assertEqual(notebook.get(name), code, f"{name} differs")


if __name__ == "__main__":
    unittest.main()
