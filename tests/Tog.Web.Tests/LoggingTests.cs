// Kopieret fra age-of-stjaer @ 5732eca
using System.Collections.Concurrent;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Tog.Web.Tests;

/// <summary>Portalens login-cookie sendes også til spillets vært. Den må aldrig ende i loggen.</summary>
public sealed class LoggingTests : IClassFixture<HostFactory>
{
    private const string Secret = "HEMMELIG-LOGIN-123";
    private readonly HostFactory _factory;

    public LoggingTests(HostFactory factory) => _factory = factory;

    [Fact]
    public async Task Cookies_og_headers_logges_ikke()
    {
        var sink = new CapturingLoggerProvider();
        using var factory = _factory.WithWebHostBuilder(b => b.ConfigureServices(s => s.AddLogging(l => l.AddProvider(sink))));
        var client = factory.CreateClient();

        foreach (var path in new[] { "/", "/healthz", "/findes/ikke.js" })
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, path);
            req.Headers.Add("Cookie", $"stj_login={Secret}; stj_profil={Secret}");
            req.Headers.Add("X-Test", Secret);
            using var _ = await client.SendAsync(req, TestContext.Current.CancellationToken);
        }

        Assert.DoesNotContain(sink.Messages, m => m.Contains(Secret, StringComparison.Ordinal));
    }

    private sealed class CapturingLoggerProvider : ILoggerProvider
    {
        public ConcurrentBag<string> Messages { get; } = [];
        public ILogger CreateLogger(string categoryName) => new Logger(Messages);
        public void Dispose() { }

        private sealed class Logger(ConcurrentBag<string> messages) : ILogger
        {
            public IDisposable? BeginScope<TState>(TState state) where TState : notnull
            {
                messages.Add(state.ToString() ?? "");
                return null;
            }

            public bool IsEnabled(LogLevel logLevel) => true;

            public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
                messages.Add(formatter(state, exception) + exception);
        }
    }
}
