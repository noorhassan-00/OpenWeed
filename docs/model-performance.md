# Model Performance

## Model Architecture

- Architecture: YOLO11n
- Image size: 416 x 416
- Batch size: 4
- Initial training: 5 epochs
- Additional fine-tuning: 15 epochs
- Training device: CPU

## Dataset

- Total images: 300
- Test images: 30
- Test annotations: 42

Supported classes:

- Cotton
- Objects
- Weed

## Overall Performance

| Metric | Initial Model | Improved Model |
|--------|---------------|----------------|
| Precision | 74.5% | 90.7% |
| Recall | 94.3% | 92.2% |
| mAP50 | 92.1% | 93.9% |
| mAP50-95 | 76.7% | 76.6% |

## Improved Model Class Performance

| Class | Precision | Recall | mAP50 |
|-------|-----------|--------|-------|
| Cotton | 100% | 84.5% | 95.5% |
| Weed | 81.4% | 99.9% | 92.3% |

## Limitations

- Small dataset and test sample.
- No objects-class annotations in the test set.
- Repeated evaluation on the same test set.
- No independent agricultural field validation.
- Performance may vary with lighting, camera quality,
  plant growth stages and environmental conditions.

These results represent experimental object detection
performance, not verified real-world spraying accuracy.
