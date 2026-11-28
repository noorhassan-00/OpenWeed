import argparse
from ultralytics import YOLO


def main():
    parser = argparse.ArgumentParser(
        description="Evaluate an OpenWeed detection model"
    )

    parser.add_argument("--data", required=True)
    parser.add_argument("--model", required=True)
    parser.add_argument("--imgsz", type=int, default=416)
    parser.add_argument("--device", default="cpu")
    parser.add_argument(
        "--split",
        choices=["val", "test"],
        default="test"
    )

    args = parser.parse_args()

    model = YOLO(args.model)

    metrics = model.val(
        data=args.data,
        imgsz=args.imgsz,
        device=args.device,
        split=args.split
    )

    print("\nEvaluation Results")
    print(f"Precision: {metrics.box.mp:.4f}")
    print(f"Recall: {metrics.box.mr:.4f}")
    print(f"mAP50: {metrics.box.map50:.4f}")
    print(f"mAP50-95: {metrics.box.map:.4f}")


if __name__ == "__main__":
    main()
