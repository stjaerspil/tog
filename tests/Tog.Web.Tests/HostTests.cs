// Kopieret fra age-of-stjaer @ 5732eca
using Xunit;
using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Tog.Web.Tests;

public sealed class HostFactory : WebApplicationFactory<Program>
{
    public string WebRoot { get; } = Directory.CreateTempSubdirectory("tog-wwwroot").FullName;

    public HostFactory()
    {
        File.WriteAllText(Path.Combine(WebRoot, "index.html"), "<!doctype html><title>Tog</title>");
        Directory.CreateDirectory(Path.Combine(WebRoot, "assets"));
        File.WriteAllText(Path.Combine(WebRoot, "assets", "main-abc123.js"), "console.log(1)");
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder) => builder.UseWebRoot(WebRoot);
}

public sealed class HostTests(HostFactory factory) : IClassFixture<HostFactory>
{
    private readonly HttpClient _client = factory.CreateClient();
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Healthz_svarer_ok()
    {
        var res = await _client.GetAsync("/healthz", Ct);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Contains("ok", await res.Content.ReadAsStringAsync(Ct));
    }

    [Theory]
    [InlineData("/")]
    [InlineData("/editor")]
    public async Task Forsiden_og_ukendte_sider_giver_klienten(string path)
    {
        var res = await _client.GetAsync(path, Ct);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Contains("Tog", await res.Content.ReadAsStringAsync(Ct));
        Assert.Equal("no-cache", res.Headers.CacheControl?.ToString());
    }

    [Fact]
    public async Task Manglende_fil_giver_404()
    {
        var res = await _client.GetAsync("/assets/findes-ikke.js", Ct);
        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }

    [Fact]
    public async Task Filer_med_hash_caches_for_evigt()
    {
        var res = await _client.GetAsync("/assets/main-abc123.js", Ct);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Contains("immutable", res.Headers.CacheControl?.ToString());
    }

    [Theory]
    [InlineData("/")]
    [InlineData("/healthz")]
    [InlineData("/findes/ikke.png")]
    public async Task Alle_svar_har_portalens_CSP(string path)
    {
        var res = await _client.GetAsync(path, Ct);
        var csp = Assert.Single(res.Headers.GetValues("Content-Security-Policy"));
        Assert.Contains("script-src 'self';", csp);
        Assert.Contains("connect-src 'self';", csp);
        Assert.Contains("img-src 'self' data: blob:;", csp);
        // Portalen ligger på samme domæne som spillet: ingen fremmede domæner i CSP'en.
        Assert.DoesNotContain("http", csp);
        Assert.Contains("frame-ancestors 'none'", csp);
        Assert.DoesNotContain("unsafe-inline", csp);
        Assert.DoesNotContain("unsafe-eval", csp);
        Assert.Equal("nosniff", Assert.Single(res.Headers.GetValues("X-Content-Type-Options")));
    }

    // Coolify fjerner /spil/tog, før værten ser adressen. Til browsertesten kan værten selv gøre det (PathBase).
    [Fact]
    public async Task Med_PathBase_virker_spillet_under_stien_og_i_roden()
    {
        using var f = factory.WithWebHostBuilder(b => b.UseSetting("PathBase", "/spil/tog"));
        var client = f.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        foreach (var sti in new[] { "/", "/spil/tog/", "/spil/tog/?kort=proeve" })
        {
            var side = await client.GetAsync(sti, Ct);
            Assert.Equal(HttpStatusCode.OK, side.StatusCode);
            Assert.Contains("Tog", await side.Content.ReadAsStringAsync(Ct));
        }

        var sund = await client.GetAsync("/spil/tog/healthz", Ct);
        Assert.Equal(HttpStatusCode.OK, sund.StatusCode);

        var fil = await client.GetAsync("/spil/tog/assets/main-abc123.js", Ct);
        Assert.Equal(HttpStatusCode.OK, fil.StatusCode);
        Assert.Contains("immutable", fil.Headers.CacheControl?.ToString());

        var mangler = await client.GetAsync("/spil/tog/assets/findes-ikke.js", Ct);
        Assert.Equal(HttpStatusCode.NotFound, mangler.StatusCode);
        Assert.Single(mangler.Headers.GetValues("Content-Security-Policy"));

        // Spillets adresse ender altid på en skråstreg.
        var uden = await client.GetAsync("/spil/tog?kort=proeve", Ct);
        Assert.Equal(HttpStatusCode.Redirect, uden.StatusCode);
        Assert.Equal("/spil/tog/?kort=proeve", uden.Headers.Location?.OriginalString);
    }

    [Fact]
    public async Task Portalens_stier_gives_ikke_som_klienten()
    {
        // /sdk/stjaer.js og /api hører til portalen. Rammer de værten (lokalt), må svaret ikke være index.html.
        var res = await _client.GetAsync("/sdk/stjaer.js", Ct);
        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }
}
