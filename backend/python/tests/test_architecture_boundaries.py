import ast
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
ROUTERS_DIR = PROJECT_ROOT / "app" / "routers"
USE_CASES_DIR = PROJECT_ROOT / "app" / "use_cases"


def _imported_modules(py_file: Path) -> set[str]:
    tree = ast.parse(py_file.read_text(encoding="utf-8"))
    modules: set[str] = set()

    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                modules.add(alias.name)
        elif isinstance(node, ast.ImportFrom):
            if node.module:
                modules.add(node.module)

    return modules


def _python_files(directory: Path) -> list[Path]:
    return [path for path in directory.glob("*.py") if path.name != "__init__.py"]


def test_routers_do_not_access_storage_directly():
    # Routers should delegate business/data logic and avoid direct storage coupling.
    disallowed = {"app.storage", "storage"}

    for py_file in _python_files(ROUTERS_DIR):
        if py_file.name == "api.py":
            continue

        imports = _imported_modules(py_file)
        assert disallowed.isdisjoint(imports), f"{py_file.name} imports storage directly: {imports & disallowed}"


def test_use_cases_do_not_depend_on_fastapi():
    # Use cases are application-layer logic and should remain framework-agnostic.
    disallowed_prefixes = ("fastapi",)

    for py_file in _python_files(USE_CASES_DIR):
        imports = _imported_modules(py_file)
        violations = sorted(module for module in imports if module.startswith(disallowed_prefixes))
        assert not violations, f"{py_file.name} depends on FastAPI: {violations}"


def test_use_cases_do_not_import_other_use_cases():
    # Use cases should not form dependency chains among themselves.
    disallowed_prefixes = ("app.use_cases", "use_cases")

    for py_file in _python_files(USE_CASES_DIR):
        imports = _imported_modules(py_file)
        violations = sorted(module for module in imports if module.startswith(disallowed_prefixes))
        assert not violations, f"{py_file.name} imports another use case module: {violations}"
