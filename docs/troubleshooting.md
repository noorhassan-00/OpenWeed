# Troubleshooting

## Python Version

OpenWeed currently targets Python 3.12.

Check your Python version:

    python --version

## Module Not Found

Activate the virtual environment before running
the application.

macOS and Linux:

    source .venv/bin/activate

Windows Command Prompt:

    .venv\Scripts\activate.bat

## Camera Not Opening

- Check camera permissions.
- Close other applications using the camera.
- Check the camera source in config.yaml.
- Try changing the camera source from 0 to 1.

On macOS, check:

System Settings > Privacy & Security > Camera

## Model Not Found

Ensure compatible model weights exist at the
path specified in config.yaml.

Default path:

    models/cotton_weed_v2.pt

## Slow Detection

- Reduce the configured image size.
- Close unnecessary background applications.
- Use a lightweight detection model.

## Sprayer Not Activating

- Ensure the system is armed.
- Ensure a weed is detected inside the zone.
- Check whether cotton or another object
  overlaps the spraying zone.
- Check whether the safety timeout was reached.

## Running Diagnostic Tests

    python -m unittest discover -s tests -v

## Reporting Issues

Include the following information:

- Operating system
- Python version
- Error message
- Steps to reproduce the issue
- Expected and actual behavior

Never include passwords, API keys or credentials
when reporting an issue.
