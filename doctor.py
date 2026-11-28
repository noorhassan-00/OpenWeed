import sys
import platform
import importlib


def main():
    print("OpenWeed System Diagnostics")
    print("-" * 35)

    print("OS:", platform.system())
    print("Architecture:", platform.machine())
    print("Python:", platform.python_version())

    passed = True

    if sys.version_info[:2] != (3, 12):
        print("[WARNING] Python 3.12 recommended")

    modules = [
        "torch",
        "ultralytics",
        "cv2",
        "numpy",
        "yaml",
        "serial"
    ]

    for module in modules:
        try:
            importlib.import_module(module)
            print(f"[PASS] {module}")
        except Exception as error:
            print(f"[FAIL] {module}: {error}")
            passed = False

    try:
        from src.settings import BASE_DIR, load_config
        config = load_config()
        print("[PASS] Configuration")

        model_path = BASE_DIR / config["model"]["path"]

        if model_path.is_file():
            print("[PASS] Model file exists")
        else:
            print("[FAIL] Model file missing")
            passed = False

    except Exception as error:
        print("[FAIL] Configuration:", error)
        passed = False

    print("-" * 35)

    if passed:
        print("Basic diagnostic checks passed.")
    else:
        print("Please resolve the reported issues.")

    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())
