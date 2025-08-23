#!/bin/bash
# Script to run BenchBot optimization tests and benchmarks

echo "===================================="
echo "BenchBot Optimization Test Suite"
echo "===================================="
echo ""

# Check if virtual environment exists
if [ ! -d "venv" ]; then
    echo "Creating virtual environment..."
    python3 -m venv venv
fi

# Activate virtual environment
source venv/bin/activate

# Install dependencies
echo "Installing dependencies..."
pip install -q -r requirements.txt
pip install -q -r requirements-test.txt

# Run unit tests
echo ""
echo "Running unit tests..."
echo "--------------------"
pytest test_optimizations.py::TestOptimizations -v --tb=short

# Run service tests
echo ""
echo "Running service tests..."
echo "----------------------"
pytest test_optimizations.py::TestServices -v --tb=short

# Run performance benchmarks
echo ""
echo "Running performance benchmarks..."
echo "--------------------------------"
python test_optimizations.py

# Run integration tests
echo ""
echo "Running integration tests..."
echo "--------------------------"
pytest test_optimizations.py::TestIntegration -v --tb=short

# Generate coverage report
echo ""
echo "Generating coverage report..."
echo "----------------------------"
pytest test_optimizations.py --cov=optimizations --cov=services --cov-report=term-missing

echo ""
echo "===================================="
echo "Test suite completed!"
echo "===================================="