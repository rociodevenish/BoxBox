using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;
using Xunit;
namespace Game.Api.Tests;

public sealed partial class QualifyingTests
{
    [Fact]
    public async Task Window_has_no_clock_a_lock_changes_until_the_last_team_locks_and_then_playback_starts()
    {
        var clock=new Clock();var token=await LobbyTests.Identity(false);
        await using var server=Server(Store(),clock);using var client=server.CreateClient();var(id,device)=await Ready(client,token,true);
        (await client.PostAsJsonAsync($"/api/lobbies/{id}/qualifying",await StartCommand(client,id))).EnsureSuccessStatusCode();
        var open=await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/qualifying");
        Assert.Equal(JsonValueKind.Null,open.GetProperty("decisionDeadlineUtc").ValueKind);
        var first=$"/api/lobbies/{id}/qualifying/teams/team-01?deviceId={device}";var second=first.Replace("team-01","team-02");
        (await client.PostAsJsonAsync(first.Replace("?","/choices?"),Choice(await client.GetFromJsonAsync<JsonElement>(first),"Safe","Safe"))).EnsureSuccessStatusCode();
        clock.Advance(3600);await server.Services.GetRequiredService<Game.Application.SessionCoordinator>().SweepWakeups();
        Assert.Equal("awaiting-decisions",(await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/qualifying")).GetProperty("lifecycle").GetString());
        var changed=await client.PostAsJsonAsync(first.Replace("?","/choices?"),Choice(await client.GetFromJsonAsync<JsonElement>(first),"All-Out","Push"));changed.EnsureSuccessStatusCode();
        Assert.Equal(new[]{"All-Out","Push"},(await client.GetFromJsonAsync<JsonElement>(first)).GetProperty("choices").EnumerateArray().Select(c=>c.GetProperty("approach").GetString()));
        (await client.PostAsJsonAsync(second.Replace("?","/choices?"),Choice(await client.GetFromJsonAsync<JsonElement>(second)))).EnsureSuccessStatusCode();
        var closed=await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/qualifying");
        Assert.Equal("session-result",closed.GetProperty("lifecycle").GetString());
        Assert.Equal(clock.GetUtcNow(),closed.GetProperty("timeline").GetProperty("startsAtUtc").GetDateTimeOffset());
        Assert.Equal(HttpStatusCode.Conflict,(await client.PostAsJsonAsync(first.Replace("?","/choices?"),Choice(await client.GetFromJsonAsync<JsonElement>(first),"Safe","Safe"))).StatusCode);
    }
    [Fact]
    public async Task Host_pause_holds_qualifying_playback_on_one_offset_and_resume_continues_from_it()
    {
        var clock=new Clock();var token=await LobbyTests.Identity(false);
        await using var server=Server(Store(),clock);using var client=server.CreateClient();var(id,device)=await Ready(client,token);
        (await client.PostAsJsonAsync($"/api/lobbies/{id}/qualifying",await StartCommand(client,id))).EnsureSuccessStatusCode();
        var uri=$"/api/lobbies/{id}/qualifying/teams/team-01?deviceId={device}";
        (await client.PostAsJsonAsync(uri.Replace("?","/choices?"),Choice(await client.GetFromJsonAsync<JsonElement>(uri)))).EnsureSuccessStatusCode();
        clock.Advance(1);
        (await client.PostAsync($"/api/lobbies/{id}/pause",null)).EnsureSuccessStatusCode();
        Assert.True((await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/qualifying")).GetProperty("timeline").TryGetProperty("pausedAtUtc",out _));
        clock.Advance(30);
        Assert.Equal(1000,(await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/phase-timeline")).GetProperty("offsetMs").GetInt32());
        (await client.PostAsync($"/api/lobbies/{id}/resume",null)).EnsureSuccessStatusCode();
        Assert.False((await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/qualifying")).GetProperty("timeline").TryGetProperty("pausedAtUtc",out _));
        clock.Advance(1);
        Assert.Equal(2000,(await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/phase-timeline")).GetProperty("offsetMs").GetInt32());
    }
    [Fact]
    public async Task Host_bailout_locks_ai_calls_for_stalled_teams_keeps_human_locks_and_closes_the_window_once()
    {
        var clock=new Clock();var token=await LobbyTests.Identity(false);
        await using var server=Server(Store(),clock);using var client=server.CreateClient();var(id,device)=await Ready(client,token,true);
        (await client.PostAsJsonAsync($"/api/lobbies/{id}/qualifying",await StartCommand(client,id))).EnsureSuccessStatusCode();
        var first=$"/api/lobbies/{id}/qualifying/teams/team-01?deviceId={device}";
        (await client.PostAsJsonAsync(first.Replace("?","/choices?"),Choice(await client.GetFromJsonAsync<JsonElement>(first),"All-Out","All-Out"))).EnsureSuccessStatusCode();
        var open=await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/qualifying");
        var bailout=new{commandId=Guid.NewGuid().ToString(),phase=1,windowRevision=open.GetProperty("windowRevision").GetInt64()};
        using var guest=server.CreateClient();guest.DefaultRequestHeaders.Authorization=new("Bearer",await LobbyTests.Identity(true));
        Assert.Equal(HttpStatusCode.Forbidden,(await guest.PostAsJsonAsync($"/api/lobbies/{id}/qualifying/finish",bailout)).StatusCode);
        (await client.PostAsJsonAsync($"/api/lobbies/{id}/qualifying/finish",bailout)).EnsureSuccessStatusCode();
        var closed=await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/qualifying");
        Assert.Equal("session-result",closed.GetProperty("lifecycle").GetString());
        Assert.Contains(closed.GetProperty("teams").EnumerateArray(),t=>t.GetProperty("teamId").GetString()=="team-02"&&t.GetProperty("source").GetString()!="human");
        Assert.Equal(new[]{"All-Out","All-Out"},(await client.GetFromJsonAsync<JsonElement>(first)).GetProperty("choices").EnumerateArray().Select(c=>c.GetProperty("approach").GetString()));
        (await client.PostAsJsonAsync($"/api/lobbies/{id}/qualifying/finish",bailout)).EnsureSuccessStatusCode();
        (await client.PostAsJsonAsync($"/api/lobbies/{id}/qualifying/finish",bailout with{commandId=Guid.NewGuid().ToString()})).EnsureSuccessStatusCode();
        Assert.Equal(closed.GetProperty("revision").GetInt64(),(await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/qualifying")).GetProperty("revision").GetInt64());
    }
    [Fact]
    public async Task Own_team_sees_range_risk_and_warnings_for_each_eligible_car_and_nobody_else_does()
    {
        var clock=new Clock();var token=await LobbyTests.Identity(false);
        await using var server=Server(Store(),clock);using var client=server.CreateClient();var(id,device)=await Ready(client,token);
        (await client.PostAsJsonAsync($"/api/lobbies/{id}/qualifying",await StartCommand(client,id))).EnsureSuccessStatusCode();
        var own=await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/qualifying/teams/team-01?deviceId={device}");
        var names=own.GetProperty("eligibleDrivers").EnumerateArray().ToDictionary(d=>d.GetProperty("entryId").GetString()!,d=>d.GetProperty("name").GetString()!);
        var cars=own.GetProperty("outlook").EnumerateArray().ToArray();
        Assert.Equal(names.Keys,cars.Select(c=>c.GetProperty("entryId").GetString()!));
        foreach(var car in cars)
        {
            var options=car.GetProperty("options").EnumerateArray().ToArray();
            Assert.Equal(new[]{"Safe","Push","All-Out"},options.Select(o=>o.GetProperty("approach").GetString()));
            var risk=options.Select(o=>o.GetProperty("mistakePercent").GetInt32()).ToArray();Assert.True(risk[0]<risk[1]&&risk[1]<risk[2]);
            foreach(var option in options)
            {
                var(best,likely,worst)=(option.GetProperty("bestPosition").GetInt32(),option.GetProperty("likelyPosition").GetInt32(),option.GetProperty("worstPosition").GetInt32());
                Assert.InRange(best,1,22);Assert.InRange(likely,best,worst);Assert.InRange(worst,likely,22);
                var warning=option.TryGetProperty("warning",out var text)?text.GetString()!:"";
                Assert.Equal(likely>16,warning.Contains($"{option.GetProperty("approach").GetString()} probably ends {names[car.GetProperty("entryId").GetString()!].Split(' ')[^1]}'s weekend in Q1"));
            }
        }
        Assert.DoesNotContain("outlook",(await client.GetStringAsync($"/api/lobbies/{id}/qualifying")),StringComparison.OrdinalIgnoreCase);
    }
    [Fact]
    public async Task Calls_stay_out_of_every_public_payload_until_playback_ends_and_then_arrive_without_a_refetch()
    {
        var clock=new Clock();var token=await LobbyTests.Identity(false);
        await using var server=Server(Store(),clock);using var client=server.CreateClient();var(id,device)=await Ready(client,token,true);
        (await client.PostAsJsonAsync($"/api/lobbies/{id}/qualifying",await StartCommand(client,id))).EnsureSuccessStatusCode();
        await using var hub=Hub(server);await hub.StartAsync();var updates=System.Threading.Channels.Channel.CreateUnbounded<JsonElement>();
        hub.On<JsonElement>("qualifyingSnapshot",s=>updates.Writer.TryWrite(s));await hub.InvokeAsync<JsonElement>("SubscribeQualifying",id);
        var first=$"/api/lobbies/{id}/qualifying/teams/team-01?deviceId={device}";
        (await client.PostAsJsonAsync(first.Replace("?","/choices?"),Choice(await client.GetFromJsonAsync<JsonElement>(first),"All-Out","All-Out"))).EnsureSuccessStatusCode();
        foreach(var payload in new[]{await client.GetStringAsync($"/api/lobbies/{id}/qualifying"),await client.GetStringAsync($"/api/lobbies/{id}/awaiting"),await client.GetStringAsync($"/api/lobbies/{id}")})
            Assert.DoesNotContain("\"All-Out\"",payload);
        var second=first.Replace("team-01","team-02");
        (await client.PostAsJsonAsync(second.Replace("?","/choices?"),Choice(await client.GetFromJsonAsync<JsonElement>(second),"Safe","Safe"))).EnsureSuccessStatusCode();
        var playing=await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/phase-timeline");
        Assert.Empty(playing.GetProperty("timeline").GetProperty("result").GetProperty("revealedCalls").EnumerateArray());
        Assert.DoesNotContain("\"All-Out\"",await client.GetStringAsync($"/api/lobbies/{id}/qualifying"));
        while(updates.Reader.TryRead(out _)){}
        clock.Advance((int)Math.Ceiling(playing.GetProperty("timeline").GetProperty("durationMs").GetInt32()/1000d));
        using var wait=new CancellationTokenSource(TimeSpan.FromSeconds(10));JsonElement revealed;
        do revealed=await updates.Reader.ReadAsync(wait.Token);while(!revealed.TryGetProperty("timeline",out var timeline)||timeline.GetProperty("result").GetProperty("revealedCalls").GetArrayLength()==0);
        var calls=revealed.GetProperty("timeline").GetProperty("result").GetProperty("revealedCalls").EnumerateArray().ToArray();
        Assert.Equal(4,calls.Length);
        Assert.Equal(new[]{"All-Out","All-Out","Safe","Safe"},calls.Select(c=>c.GetProperty("call").GetString()));
        Assert.Equal(new[]{"team-01","team-01","team-02","team-02"},calls.Select(c=>c.GetProperty("teamId").GetString()));
    }
    [Fact]
    public async Task Host_bailout_on_the_last_window_starts_the_race_and_tells_lobby_screens()
    {
        var clock=new Clock();var token=await LobbyTests.Identity(false);
        await using var server=Server(Store(),clock);using var client=server.CreateClient();var(id,device)=await Ready(client,token);
        (await client.PostAsJsonAsync($"/api/lobbies/{id}/qualifying",await StartCommand(client,id))).EnsureSuccessStatusCode();
        await using var hub=Hub(server,token);var lobbies=System.Threading.Channels.Channel.CreateUnbounded<JsonElement>();
        hub.On<JsonElement>("lobbySnapshot",s=>lobbies.Writer.TryWrite(s));await hub.StartAsync();await hub.InvokeAsync<JsonElement>("SubscribeLobby",id,device);
        for(var stage=1;stage<=3;stage++)
        {
            await QualifyingBailout.FinishOpenWindow(client,id);
            var state=await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/qualifying");
            if(stage<3)(await client.PostAsJsonAsync($"/api/lobbies/{id}/qualifying/continue",new{commandId=Guid.NewGuid().ToString(),phase=stage,windowRevision=state.GetProperty("windowRevision").GetInt64()})).EnsureSuccessStatusCode();
        }
        Assert.Equal("grid-ready",(await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/qualifying")).GetProperty("lifecycle").GetString());
        using var wait=new CancellationTokenSource(TimeSpan.FromSeconds(10));JsonElement lobby;
        do lobby=await lobbies.Reader.ReadAsync(wait.Token);while(lobby.GetProperty("lifecycle").GetString()!="started");
    }

}
