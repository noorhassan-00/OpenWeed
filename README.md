# OpenWeed

An AI-powered weed detection and precision spraying
simulation system for cotton farming.

## Overview

OpenWeed aims to reduce unnecessary herbicide usage
and support agricultural automation through computer
vision and intelligent spraying decisions.

## Features

- Real-time weed detection using YOLO11n
- Cotton and weed classification
- Configurable spraying zone
- Simulated precision spraying
- Manual arming and disarming
- Automatic spraying timeout
- Modular software architecture
- Automated unit tests
- Cross-platform setup scripts

## Technology Stack

- Python 3.12
- YOLO11n
- PyTorch
- OpenCV
- NumPy
- PyYAML
- Git and GitHub Actions

## Installation

### macOS and Linux

    chmod +x setup.sh
    ./setup.sh
    source .venv/bin/activate

### Windows

    setup.bat
    .venv\Scripts\activate.bat

## Model Setup

Place compatible trained model weights inside
the models directory.

The default model filename is:

    cotton_weed_v2.pt

Model weights are not currently distributed.

## Running OpenWeed

    python app.py

## Controls

| Key | Action |
|-----|--------|
| A | Arm sprayer |
| S | Disarm sprayer |
| Q | Quit application |

## Configuration

Edit config.yaml to customize:

- Model path
- Detection confidence
- Camera source
- Image size
- Spraying zone
- Simulation timeout

## Testing

    python -m unittest discover -s tests -v

## Project Structure

    OpenWeed/
    ├── app.py
    ├── config.yaml
    ├── src/
    ├── models/
    ├── training/
    ├── firmware/
    ├── tests/
    ├── docs/
    ├── setup.sh
    ├── setup.bat
    └── requirements.txt

## Development Status

Version: 0.1.0

Status: Experimental prototype

Tested locally on Intel macOS.
Windows and Linux compatibility remains unverified.

## Safety and Limitations

OpenWeed currently operates in simulation mode only.
It is not validated for real agricultural deployment.

Detection errors may occur. Software safety checks
do not guarantee physical hardware safety.

## Contributing

See CONTRIBUTING.md for contribution guidelines.

## Roadmap

- Improved detection accuracy
- Performance optimization
- Graphical dashboard
- Detection analytics
- Water-only hardware demonstration
- Agricultural field evaluation

## License

OpenWeed is licensed under the GNU Affero General Public License v3.0.

See [LICENSE](LICENSE) for the full license text.

Third-party datasets and model weights remain subject to their respective licensing terms.

## Documentation

| Document | Description |
|----------|-------------|
| [Architecture](docs/architecture.md) | System design and components |
| [Dataset](docs/dataset.md) | Dataset information and attribution |
| [Model Performance](docs/model-performance.md) | Training and evaluation results |
| [Troubleshooting](docs/troubleshooting.md) | Common errors and solutions |
| [Contributing](CONTRIBUTING.md) | Contribution guidelines |
| [Changelog](CHANGELOG.md) | Project version history |
| [Models](models/README.md) | Model setup information |

## System Diagnostics

Before launching OpenWeed, check your environment:

    python doctor.py

This checks installed dependencies, configuration
validity and model file availability.
