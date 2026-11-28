# OpenWeed Architecture

## Components

| File | Responsibility |
|------|----------------|
| app.py | Application coordination |
| settings.py | Configuration and validation |
| detector.py | AI object detection |
| camera.py | Camera management |
| zone.py | Spraying zone calculations |
| sprayer.py | Simulation and safety logic |
| interface.py | Visual display and controls |

## Processing Pipeline

1. Capture a camera frame.
2. Detect objects using YOLO11n.
3. Calculate the spraying zone.
4. Check detected objects for zone overlap.
5. Evaluate spraying conditions.
6. Update simulated sprayer state.
7. Display results.
8. Repeat until the application closes.

## Design Principles

- Separation of concerns
- Modular architecture
- Maintainability
- Configurable behavior
- Automated testing
- Safety-first simulation

## Extensibility

Developers can replace individual modules,
upgrade the detection model, redesign the
interface or extend camera support.

## Safety

The application starts in a disarmed state.
Spraying is simulated and requires manual arming.

Detected cotton or other objects inside the
spraying zone prevent simulated spraying.

A software timeout limits continuous activation
during the processing loop.

Physical hardware control is not implemented.
