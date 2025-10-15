# Contributing to BenchBot

First off, thank you for considering contributing to BenchBot! It's people like you that make BenchBot such a great tool.

## Code of Conduct

This project and everyone participating in it is governed by the [BenchBot Code of Conduct](CODE_OF_CONDUCT.md). By participating, you are expected to uphold this code. Please report unacceptable behavior to [email protected]

## How Can I Contribute?

There are many ways to contribute to BenchBot, from writing tutorials or blog posts, improving the documentation, submitting bug reports and feature requests or writing code which can be incorporated into BenchBot itself.

### Reporting Bugs

Before reporting a bug, please check the [issues](https://github.com/your-username/benchbot/issues) to see if someone has already reported it. If you can't find an existing issue, please open a new one. Be sure to include a **title and clear description**, as much relevant information as possible, and a **code sample** or an **executable test case** demonstrating the expected behavior that is not occurring.

### Suggesting Enhancements

If you have an idea for a new feature, please open an issue to discuss it. This allows us to coordinate our efforts and avoid duplicating work.

### Pull Requests

We love pull requests! Here's a quick guide:

1.  Fork the repo and create your branch from `main`.
2.  If you've added code that should be tested, add tests.
3.  If you've changed APIs, update the documentation.
4.  Ensure the test suite passes.
5.  Make sure your code lints.
6.  Issue that pull request!

## Getting Started

1.  **Clone the repository:**

    ```bash
    git clone https://github.com/your-username/benchbot.git
    cd benchbot/frontend
    ```

2.  **Install dependencies:**

    ```bash
    npm install
    ```

3.  **Set up environment variables:**

    Create a `.env.local` file in the `frontend` directory and add your OpenAI API key:

    ```
    OPENAI_API_KEY=your_openai_key
    ```

4.  **Run the development server:**

    ```bash
    npm run dev
    ```

    The application will be available at `http://localhost:3000`.

## Development Workflow

1.  **Create a branch:**

    ```bash
    git checkout -b your-branch-name
    ```

2.  **Make your changes.**

3.  **Run tests:**

    ```bash
    npm test
    ```

4.  **Lint your code:**

    ```bash
    npm run lint
    ```

5.  **Commit your changes:**

    Please follow the commit message conventions. See the "Commit Messages" section below.

6.  **Push to your fork and submit a pull request.**

### Working with External Signals

The external signals feature is located in the `frontend/lib/external` directory. The fetcher functions in this directory are mocked to return random data. When working on this feature, you can modify the mock data to test different scenarios. To use real data, you will need to replace the mock functions with actual API calls to the external services.

## Coding Style

We use ESLint and Prettier to enforce a consistent coding style. You can run the linter and formatter with the following commands:

```bash
# Lint your code
npm run lint

# Fix linting errors automatically
npm run lint:fix

# Format your code
npm run format
```

Please make sure your code is formatted and free of linting errors before submitting a pull request.

## Testing

We use Jest and React Testing Library for testing. Please add tests for any new features or bug fixes. You can run the tests with the following command:

```bash
npm test
```

To run the tests with coverage, use:

```bash
npm run test:ci
```

## Commit Messages

We follow the [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) specification. Please format your commit messages as follows:

```
<type>[optional scope]: <description>

[optional body]

[optional footer(s)]
```

**Example:**

```
feat: Add Excel export functionality

- Implemented Excel export using ExcelJS.
- Added a new API route for generating Excel files.
- Added a new button to the UI for downloading Excel files.
```
