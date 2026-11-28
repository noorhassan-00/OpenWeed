# OpenWeed Training Guide

## Dataset Preparation

Download a compatible cotton weed detection dataset
in Ultralytics YOLO format.

See docs/dataset.md for the original dataset source.

## Directory Structure

    datasets/
    └── cotton-weed/
        ├── data.yaml
        ├── train/
        │   ├── images/
        │   └── labels/
        ├── valid/
        │   ├── images/
        │   └── labels/
        └── test/
            ├── images/
            └── labels/

## Dataset Configuration

Example data.yaml:

    path: /absolute/path/to/datasets/cotton-weed
    train: train/images
    val: valid/images
    test: test/images

    nc: 3
    names: ['cotton', 'objects', 'weed']

Replace the dataset path with your actual path.

## Requirements

- Python 3.12
- OpenWeed dependencies
- Dataset in YOLO format
- Internet access for initial pretrained weights

## Security

Never commit dataset API keys, credentials
or private datasets to GitHub.

## Recommendations

- Keep training and testing datasets separate.
- Use validation data for model improvements.
- Use test data for final evaluation.
- Verify annotations before training.
- Respect dataset licensing requirements.

## Stage 1: Initial Training

    python training/train.py --data datasets/cotton-weed/data.yaml --model yolo11n.pt --epochs 5

Default output:

    runs/openweed/training/weights/best.pt

## Stage 2: Fine-Tuning

    python training/train.py --data datasets/cotton-weed/data.yaml --model runs/openweed/training/weights/best.pt --epochs 15

Locate the best.pt file in the new training
output directory.

## Model Deployment

Copy the fine-tuned best.pt file into the
models directory and rename it to:

    cotton_weed_v2.pt

## Model Evaluation

    python training/evaluate.py --data datasets/cotton-weed/data.yaml --model models/cotton_weed_v2.pt --split test

## Launch OpenWeed

    python app.py

## Reproducibility

Results may vary depending on hardware,
library versions, random seeds and dataset
preparation.


## Stage 1: Initial Training

    python training/train.py --data datasets/cotton-weed/data.yaml --model yolo11n.pt --epochs 5

Default output:

    runs/openweed/training/weights/best.pt

## Stage 2: Fine-Tuning

    python training/train.py --data datasets/cotton-weed/data.yaml --model runs/openweed/training/weights/best.pt --epochs 15

Locate the best.pt file in the new training
output directory.

## Model Deployment

Copy the fine-tuned best.pt file into the
models directory and rename it to:

    cotton_weed_v2.pt

## Model Evaluation

    python training/evaluate.py --data datasets/cotton-weed/data.yaml --model models/cotton_weed_v2.pt --split test

## Launch OpenWeed

    python app.py

## Reproducibility

Results may vary depending on hardware,
library versions, random seeds and dataset
preparation.

