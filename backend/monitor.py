#!/usr/bin/env python3
"""
Real-time monitoring dashboard for BenchBot API
Usage: python monitor.py [--host localhost] [--port 8000]
"""
import asyncio
import argparse
import json
import sys
from datetime import datetime
from typing import Dict, Any
import httpx
from rich.console import Console
from rich.table import Table
from rich.live import Live
from rich.layout import Layout
from rich.panel import Panel
from rich.progress import Progress, SpinnerColumn, TextColumn

console = Console()

class BenchBotMonitor:
    """Real-time monitoring for BenchBot API."""
    
    def __init__(self, host: str = "localhost", port: int = 8000):
        self.base_url = f"http://{host}:{port}"
        self.client = httpx.AsyncClient(timeout=5.0)
        self.metrics_history = []
        self.max_history = 100
    
    async def fetch_health(self) -> Dict[str, Any]:
        """Fetch health endpoint data."""
        try:
            response = await self.client.get(f"{self.base_url}/health")
            if response.status_code == 200:
                return response.json()
        except Exception as e:
            console.print(f"[red]Error fetching health: {e}[/red]")
        return {}
    
    def create_metrics_table(self, metrics: Dict) -> Table:
        """Create a table for metrics display."""
        table = Table(title="Performance Metrics", show_header=True)
        table.add_column("Metric", style="cyan", width=30)
        table.add_column("Value", style="green", width=20)
        
        if metrics:
            table.add_row("Total Requests", str(metrics.get("requests_total", 0)))
            table.add_row("Successful", str(metrics.get("requests_success", 0)))
            table.add_row("Failed", str(metrics.get("requests_failed", 0)))
            
            success_rate = metrics.get("success_rate", 0)
            table.add_row("Success Rate", f"{success_rate:.1%}")
            
            avg_time = metrics.get("avg_processing_time", 0)
            table.add_row("Avg Processing Time", f"{avg_time:.3f}s")
            
            p95_time = metrics.get("p95_processing_time", 0)
            table.add_row("P95 Processing Time", f"{p95_time:.3f}s")
            
            table.add_row("Reports Generated", str(metrics.get("reports_generated", 0)))
            table.add_row("Charts Generated", str(metrics.get("charts_generated", 0)))
            table.add_row("Cache Hits", str(metrics.get("cache_hits", 0)))
            table.add_row("Cache Misses", str(metrics.get("cache_misses", 0)))
            
            cache_ratio = metrics.get("cache_hits", 0) / max(
                metrics.get("cache_hits", 0) + metrics.get("cache_misses", 0), 1
            )
            table.add_row("Cache Hit Ratio", f"{cache_ratio:.1%}")
            
            table.add_row("AI API Calls", str(metrics.get("ai_calls", 0)))
            table.add_row("AI Tokens Used", str(metrics.get("ai_tokens_used", 0)))
        
        return table
    
    def create_cache_table(self, cache_data: Dict) -> Table:
        """Create a table for cache statistics."""
        table = Table(title="Cache Statistics", show_header=True)
        table.add_column("Stat", style="cyan", width=30)
        table.add_column("Value", style="yellow", width=20)
        
        if cache_data:
            table.add_row("Entries", str(cache_data.get("entries", 0)))
            table.add_row("Max Entries", str(cache_data.get("max_entries", 100)))
            
            size_bytes = cache_data.get("total_size_bytes", 0)
            size_mb = size_bytes / (1024 * 1024)
            table.add_row("Total Size", f"{size_mb:.2f} MB")
            
            table.add_row("Total Accesses", str(cache_data.get("total_accesses", 0)))
            table.add_row("TTL (seconds)", str(cache_data.get("ttl_seconds", 300)))
        
        return table
    
    def create_system_panel(self, health_data: Dict) -> Panel:
        """Create a panel for system status."""
        status = health_data.get("status", "unknown")
        
        if status == "ok" or status == "healthy":
            status_color = "green"
            status_emoji = "✅"
        else:
            status_color = "red"
            status_emoji = "❌"
        
        content = f"""
[{status_color}]Status: {status} {status_emoji}[/{status_color}]
Version: {health_data.get('version', 'unknown')}
Timestamp: {health_data.get('timestamp', 'N/A')}
OpenAI: {health_data.get('openai', 'unknown')}
Dry Run: {health_data.get('dry_run', False)}
        """
        
        return Panel(content, title="System Status", border_style="blue")
    
    async def monitor_loop(self, refresh_interval: int = 5):
        """Main monitoring loop."""
        layout = Layout()
        layout.split_column(
            Layout(name="header", size=3),
            Layout(name="body"),
            Layout(name="footer", size=3)
        )
        
        layout["header"].update(
            Panel("[bold cyan]BenchBot API Monitor[/bold cyan]", border_style="cyan")
        )
        
        layout["footer"].update(
            Panel(f"Refresh interval: {refresh_interval}s | Press Ctrl+C to exit", 
                  border_style="dim")
        )
        
        with Live(layout, refresh_per_second=1, console=console) as live:
            while True:
                try:
                    # Fetch health data
                    health_data = await self.fetch_health()
                    
                    # Store metrics history
                    if "metrics" in health_data:
                        self.metrics_history.append({
                            "timestamp": datetime.now(),
                            "metrics": health_data["metrics"]
                        })
                        if len(self.metrics_history) > self.max_history:
                            self.metrics_history.pop(0)
                    
                    # Create display components
                    body_layout = Layout()
                    body_layout.split_row(
                        Layout(name="left"),
                        Layout(name="right")
                    )
                    
                    left_layout = Layout()
                    left_layout.split_column(
                        Layout(self.create_system_panel(health_data), size=10),
                        Layout(self.create_metrics_table(health_data.get("metrics", {})))
                    )
                    
                    right_layout = Layout()
                    
                    # Handle different cache data formats
                    cache_data = health_data.get("cache_optimized") or health_data.get("cache_legacy", {})
                    right_layout.update(self.create_cache_table(cache_data))
                    
                    body_layout["left"].update(left_layout)
                    body_layout["right"].update(right_layout)
                    
                    layout["body"].update(body_layout)
                    
                    # Wait for refresh interval
                    await asyncio.sleep(refresh_interval)
                    
                except KeyboardInterrupt:
                    break
                except Exception as e:
                    console.print(f"[red]Monitor error: {e}[/red]")
                    await asyncio.sleep(refresh_interval)
    
    async def close(self):
        """Clean up resources."""
        await self.client.aclose()

async def main():
    """Main entry point."""
    parser = argparse.ArgumentParser(description="Monitor BenchBot API")
    parser.add_argument("--host", default="localhost", help="API host")
    parser.add_argument("--port", type=int, default=8000, help="API port")
    parser.add_argument("--interval", type=int, default=5, help="Refresh interval (seconds)")
    
    args = parser.parse_args()
    
    monitor = BenchBotMonitor(host=args.host, port=args.port)
    
    console.print(f"[cyan]Connecting to BenchBot API at {monitor.base_url}...[/cyan]")
    
    try:
        # Test connection
        health = await monitor.fetch_health()
        if health:
            console.print("[green]✅ Connected successfully![/green]")
            console.print("[yellow]Starting monitoring dashboard...[/yellow]\n")
            await monitor.monitor_loop(refresh_interval=args.interval)
        else:
            console.print("[red]❌ Failed to connect to API[/red]")
            sys.exit(1)
    except KeyboardInterrupt:
        console.print("\n[yellow]Monitoring stopped by user[/yellow]")
    finally:
        await monitor.close()

if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        console.print("\n[yellow]Goodbye! 👋[/yellow]")